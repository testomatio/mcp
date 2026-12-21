import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../src/mcp/create-server.js';
import { TOOL_DEFINITIONS } from '../src/mcp/tool-definitions.js';

describe('createMcpServer', () => {
  it('builds a request scoped server', () => {
    const server = createMcpServer({
      token: 'tstmt_x',
      projectId: 'demo',
      baseUrl: 'https://beta.testomat.io',
    });

    expect(server.config).toEqual({
      token: 'tstmt_x',
      projectId: 'demo',
      baseUrl: 'https://beta.testomat.io',
      multiProject: false,
    });
    expect(server.toolRegistry.apiClient.projectId).toBe('demo');
    expect(server.toolRegistry.apiClient.http.baseUrl).toBe('https://beta.testomat.io');
    expect(server.tools.some((tool) => tool.inputSchema.properties.project_id)).toBe(false);
    expect(typeof server.connect).toBe('function');
    expect(typeof server.close).toBe('function');
  });

  it('adds project_id to project-scoped tools in multi-project mode', () => {
    const server = createMcpServer({
      token: 'testomat_general',
      baseUrl: 'https://app.testomat.io',
      multiProject: true,
    });

    expect(server.config.multiProject).toBe(true);
    const byName = new Map(server.tools.map((tool) => [tool.name, tool]));
    expect(byName.get('tests').inputSchema.properties.project_id.type).toBe('string');
    expect(byName.get('project_info').inputSchema.properties.project_id.type).toBe('string');
    expect(byName.get('system_ping').inputSchema.properties.project_id).toBeUndefined();
    expect(byName.get('tql_help').inputSchema.properties.project_id).toBeUndefined();
    // the shared catalog is not mutated
    expect(TOOL_DEFINITIONS.find((tool) => tool.name === 'tests').inputSchema.properties.project_id).toBeUndefined();
  });

  it('isolates configuration per instance', () => {
    const first = createMcpServer({ token: 'a', projectId: 'one', baseUrl: 'https://app.testomat.io' });
    const second = createMcpServer({ token: 'b', projectId: 'two', baseUrl: 'https://beta.testomat.io' });

    expect(first.toolRegistry.apiClient.http.token).toBe('a');
    expect(second.toolRegistry.apiClient.http.token).toBe('b');
    expect(first.toolRegistry.apiClient.projectId).toBe('one');
    expect(second.toolRegistry.apiClient.projectId).toBe('two');
  });

  it('closes the server and its API session only once', async () => {
    const server = createMcpServer({ token: 'a', projectId: 'one', baseUrl: 'https://app.testomat.io' });
    const stopSession = vi.fn(async () => {});
    const closeProtocol = vi.fn(async () => {});
    server.apiClient.stopSession = stopSession;
    server.server.close = closeProtocol;

    await Promise.all([server.close(), server.close()]);

    expect(closeProtocol).toHaveBeenCalledTimes(1);
    expect(stopSession).toHaveBeenCalledTimes(1);
  });
});
