import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { TestomatioApiClient } from '../api/testomatio-client.js';
import { TOOL_DEFINITIONS } from './tool-definitions.js';
import { ToolRegistry } from './tool-registry.js';
import { PROJECT_AGNOSTIC_TOOLS, withProjectParam, resolveProjectArgs } from './multi-project.js';
import { createLogger } from '../core/logger.js';
import { getPackageVersion } from '../config/package-version.js';

export class TestomatioMCPServer {
  constructor({
    config,
    apiClient,
    logger,
    tools = TOOL_DEFINITIONS,
    name = 'testomatio-mcp-server',
    registryOptions = {},
    createApiClient,
    version,
    jsonSchemaValidator,
  }) {
    this.config = config;
    this.apiClient = apiClient;
    this.logger = logger || createLogger();
    this.registryOptions = registryOptions;
    this.tools = config.multiProject ? withProjectParam(tools) : tools;
    this.toolRegistry = new ToolRegistry({
      config,
      apiClient,
      logger: this.logger,
      tools: this.tools,
      ...registryOptions,
    });
    // In multi-project mode every project gets its own registry (and API client/session).
    this.projectRegistries = new Map();
    this.createApiClient =
      createApiClient ||
      ((projectId) => new TestomatioApiClient({ ...config, projectId, logger: this.logger }));
    this.closePromise = null;
    this.sessionCleanupPromise = null;

    this.server = new Server(
      {
        name,
        version: version || getPackageVersion(),
      },
      {
        capabilities: {
          tools: {},
        },
        jsonSchemaValidator,
      }
    );

    this.setupHandlers();
  }

  setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: this.tools,
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const toolName = request.params.name;
      const args = request.params.arguments || {};
      this.logger.info('Tool call', { toolName });

      return this.execute(toolName, args);
    });
  }

  async execute(toolName, args = {}) {
    // Single-project mode, or a tool the registry doesn't know (it reports that error itself).
    if (!this.config.multiProject || !this.toolRegistry.handlers[toolName]) {
      return this.toolRegistry.execute(toolName, args);
    }

    if (PROJECT_AGNOSTIC_TOOLS.has(toolName)) {
      return this.toolRegistry.execute(toolName, args);
    }

    let resolved;
    try {
      resolved = resolveProjectArgs(toolName, args, this.config);
    } catch (error) {
      return this.toolRegistry.asText({ error: error?.message || 'Unknown execution error' });
    }

    return this.registryFor(resolved.projectId).execute(toolName, resolved.args);
  }

  registryFor(projectId) {
    if (!this.projectRegistries.has(projectId)) {
      this.projectRegistries.set(
        projectId,
        new ToolRegistry({
          config: { ...this.config, projectId },
          apiClient: this.createApiClient(projectId),
          logger: this.logger,
          tools: this.tools,
          ...this.registryOptions,
        })
      );
    }

    return this.projectRegistries.get(projectId);
  }

  async connect(transport) {
    await this.server.connect(transport);
  }

  async run() {
    await this.connect(new StdioServerTransport());
    this.installSessionCleanup();
    this.logger.info('Testomatio MCP server started');
  }

  close() {
    if (!this.closePromise) {
      this.closePromise = (async () => {
        try {
          await this.server.close();
        } finally {
          await this.#stopSession();
        }
      })();
    }

    return this.closePromise;
  }

  installSessionCleanup() {
    this.server.onclose = () => {
      void this.#stopSession();
    };

    process.once('beforeExit', () => {
      void this.#stopSession();
    });

    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, async () => {
        await this.#stopSession();
        process.exit(0);
      });
    }
  }

  #stopSession() {
    if (!this.sessionCleanupPromise) {
      this.sessionCleanupPromise = Promise.resolve().then(async () => {
        await this.apiClient?.stopSession?.();
        for (const registry of this.projectRegistries.values()) {
          await registry.apiClient?.stopSession?.();
        }
      });
    }

    return this.sessionCleanupPromise;
  }
}
