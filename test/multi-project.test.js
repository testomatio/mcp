import { describe, expect, it, vi } from 'vitest';
import { TestomatioMCPServer } from '../src/mcp/server.js';
import { NotImplementedToolError } from '../src/core/errors.js';

const silentLogger = {
  error() {},
  warn() {},
  info() {},
  debug() {},
};

function createProjectClient(projectId, overrides = {}) {
  return {
    projectId,
    stopSession: vi.fn(async () => {}),
    list: vi.fn().mockResolvedValue({
      data: [{ id: projectId }],
      meta: { total: 1, page: 1, per_page: 10 },
    }),
    get: vi.fn().mockResolvedValue({ data: { id: projectId } }),
    create: vi.fn().mockResolvedValue({ data: { id: 'new' } }),
    update: vi.fn().mockResolvedValue({ data: { id: 'x' } }),
    delete: vi.fn().mockResolvedValue({ data: { id: 'x' } }),
    ...overrides,
  };
}

function createServer({ multiProject = true, projectId = '', clientOverrides } = {}) {
  const clients = new Map();
  const createApiClient = vi.fn((id) => {
    const client = createProjectClient(id, clientOverrides?.(id));
    clients.set(id, client);
    return client;
  });

  const server = new TestomatioMCPServer({
    config: { token: 'testomat_general', projectId, baseUrl: 'https://app.testomat.io', multiProject },
    apiClient: createProjectClient(projectId),
    logger: silentLogger,
    createApiClient,
  });

  return { server, clients, createApiClient };
}

async function resultOf(server, name, args) {
  const response = await server.execute(name, args);
  return JSON.parse(response.content[0].text);
}

describe('multi-project dispatch', () => {
  it('routes a tool call to the registry of the requested project and strips project_id', async () => {
    const { server, clients } = createServer();

    const payload = await resultOf(server, 'tests', {
      command: 'list',
      project_id: 'alpha',
      tql: "priority == 'high'",
    });

    expect(payload.data[0].id).toBe('alpha');
    const [resource, query] = clients.get('alpha').list.mock.calls[0];
    expect(resource).toBe('tests');
    expect(query.tql).toBe("priority == 'high'");
    expect(query.project_id).toBeUndefined();
    expect([...clients.keys()]).toEqual(['alpha']);
  });

  it('reuses one registry and api client per project', async () => {
    const { server, clients, createApiClient } = createServer();

    await resultOf(server, 'tests', { command: 'list', project_id: 'alpha' });
    await resultOf(server, 'suites', { command: 'list', project_id: ' alpha ' });
    await resultOf(server, 'runs', { command: 'list', project_id: 'beta' });

    expect(createApiClient).toHaveBeenCalledTimes(2);
    expect([...clients.keys()]).toEqual(['alpha', 'beta']);
    expect(server.projectRegistries.get('alpha').config.projectId).toBe('alpha');
  });

  it('falls back to the default project', async () => {
    const { server, clients } = createServer({ projectId: 'default' });

    const payload = await resultOf(server, 'project_info', {});

    expect(payload.data.id).toBe('default');
    expect(clients.get('default').get).toHaveBeenCalledWith('info');
  });

  it('reports a missing project instead of calling the api', async () => {
    const { server, clients } = createServer();

    const payload = await resultOf(server, 'tests', { command: 'list' });

    expect(payload.error).toMatch(/project_id is required/);
    expect(clients.size).toBe(0);
  });

  it('keeps project-agnostic tools working without a project', async () => {
    const { server, clients } = createServer();

    const ping = await resultOf(server, 'system_ping', { project_id: 'ignored' });
    const help = await server.execute('tql_help', {});

    expect(ping.status).toBe('ok');
    expect(ping.multiProject).toBe(true);
    expect(help.content[0].text).toContain('TQL');
    expect(clients.size).toBe(0);
  });

  it('does not cross projects for interleaved calls', async () => {
    let releaseAlpha;
    const pendingAlphaList = () =>
      new Promise((resolve) => {
        releaseAlpha = resolve;
      });
    const { server, clients } = createServer({
      clientOverrides: (id) => (id === 'alpha' ? { list: vi.fn(pendingAlphaList) } : {}),
    });

    const alphaCall = server.execute('tests', { command: 'list', project_id: 'alpha' });
    const beta = await resultOf(server, 'tests', { command: 'list', project_id: 'beta' });

    expect(beta.data[0].id).toBe('beta');
    expect(clients.get('alpha').list).toHaveBeenCalledTimes(1);
    expect(clients.get('beta').list).toHaveBeenCalledTimes(1);

    releaseAlpha({ data: [{ id: 'alpha' }], meta: { total: 1, page: 1, per_page: 10 } });
    const alpha = JSON.parse((await alphaCall).content[0].text);
    expect(alpha.data[0].id).toBe('alpha');
  });

  it('still rejects unknown tools', async () => {
    const { server } = createServer();

    await expect(server.execute('nope', {})).rejects.toBeInstanceOf(NotImplementedToolError);
  });

  it('ignores project_id in single-project mode', async () => {
    const { server, clients, createApiClient } = createServer({
      multiProject: false,
      projectId: 'only',
    });

    const payload = await resultOf(server, 'tests', { command: 'list', project_id: 'other' });

    // unchanged behavior: the single registry serves the call; project_id never reaches the API
    const [, query] = server.toolRegistry.apiClient.list.mock.calls[0];
    expect(query.project_id).toBeUndefined();
    expect(payload.data[0].id).toBe('only');
    expect(createApiClient).not.toHaveBeenCalled();
    expect(clients.size).toBe(0);
  });

  it('stops the api sessions of every project on close', async () => {
    const { server, clients } = createServer();

    await resultOf(server, 'tests', { command: 'list', project_id: 'alpha' });
    await resultOf(server, 'tests', { command: 'list', project_id: 'beta' });
    await server.close();

    expect(server.apiClient.stopSession).toHaveBeenCalledTimes(1);
    expect(clients.size).toBe(2);
    for (const client of clients.values()) {
      expect(client.stopSession).toHaveBeenCalledTimes(1);
    }
  });
});
