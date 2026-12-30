import { describe, expect, it, vi } from 'vitest';
import { ToolRegistry } from '../src/mcp/tool-registry.js';
import { selectTools } from '../src/mcp/tool-profiles.js';
import { EXAMPLES_TOOL } from '../src/mcp/definitions/examples.js';

const silentLogger = {
  error() {},
  warn() {},
  info() {},
  debug() {},
};

function createRegistry() {
  const apiClient = {
    list: vi.fn().mockResolvedValue({ data: [{ id: 42, data: ['admin', '123'] }] }),
    create: vi.fn().mockResolvedValue({ data: { id: 'new' } }),
    update: vi.fn().mockResolvedValue({ data: { id: 42 } }),
    delete: vi.fn().mockResolvedValue({}),
  };

  const registry = new ToolRegistry({
    config: { projectId: 'project', baseUrl: 'https://app.testomat.io' },
    apiClient,
    logger: silentLogger,
  });

  return { registry, apiClient };
}

describe('examples tool', () => {
  it('lists rows of a test', async () => {
    const { registry, apiClient } = createRegistry();

    await registry.execute('examples', { command: 'list', test_id: 'be779025', page: 2 });

    const [resource, query] = apiClient.list.mock.calls[0];
    expect(resource).toBe('tests/be779025/examples');
    expect(query.page).toBe(2);
  });

  it('updates a row of a test in a branch', async () => {
    const { registry, apiClient } = createRegistry();

    await registry.execute('examples', {
      command: 'update',
      test_id: 'be779025',
      example_id: 42,
      data: ['admin', '456'],
      branch: 'feature',
    });

    expect(apiClient.update).toHaveBeenCalledWith(
      'tests/be779025/examples',
      42,
      { title: undefined, data: ['admin', '456'] },
      { branch: 'feature' }
    );
  });

  it('clears test parametrization', async () => {
    const { registry, apiClient } = createRegistry();

    await registry.execute('examples', { command: 'clear', test_id: 'be779025' });

    expect(apiClient.delete).toHaveBeenCalledWith('tests/be779025/examples', '', { branch: undefined });
  });

  it('requires the test id', async () => {
    const { registry, apiClient } = createRegistry();

    const response = await registry.execute('examples', { command: 'create', data: ['admin'] });

    expect(JSON.parse(response.content[0].text).error).toBe('Missing required argument: test_id');
    expect(apiClient.create).not.toHaveBeenCalled();
  });

  it('keeps only read commands in the read profile', () => {
    const [tool] = selectTools([EXAMPLES_TOOL], 'read');

    expect(tool.inputSchema.properties.command.enum).toEqual(['list', 'get']);
    expect(tool.inputSchema.properties.data).toBeUndefined();
  });
});

describe('tests tool parameters', () => {
  it('sends examples headers and rows on create', async () => {
    const { registry, apiClient } = createRegistry();

    await registry.execute('tests', {
      command: 'create',
      title: 'Login',
      suite_id: 'S1',
      examples_headers: ['login', 'password'],
      examples: [{ data: ['admin', '123'] }],
    });

    const [resource, body] = apiClient.create.mock.calls[0];
    expect(resource).toBe('tests');
    expect(body.examples_headers).toEqual(['login', 'password']);
    expect(body.examples).toEqual([{ data: ['admin', '123'] }]);
  });
});
