import { buildEntityTool } from './entity-tool.js';
import { branchParam, paginationParams } from './params.js';

export const EXAMPLES_TOOL_SPEC = {
  name: 'examples',
  countGroupBy: false,
  summary:
    'Manage example rows of a parametrized test (/api/v2/{project_id}/tests/{test_id}/examples); row `data` values are positional to the test `examples_headers`.',
  commands: {
    list: 'List example rows of a test',
    get: 'Get example row by ID',
    create: 'Add example row to a test (data required)',
    update: 'Update example row in place: data replaces the whole row',
    delete: 'Delete example row (test runs keep their results)',
    clear: 'Clear test parametrization: delete all rows and reset parameter headers',
  },
  params: {
    test_id: {
      commands: ['list', 'get', 'create', 'update', 'delete', 'clear'],
      type: 'string',
      description: 'Test ID',
    },
    example_id: {
      commands: ['get', 'update', 'delete'],
      type: 'integer',
      description: 'Example row ID',
    },
    title: {
      commands: ['create', 'update'],
      type: 'string',
      description: 'Row title',
    },
    data: {
      commands: ['create', 'update'],
      type: 'array',
      items: { type: 'string' },
      description:
        'Parameter values in the order of `examples_headers` (read them with tests get + with_examples, change with tests update); not more values than headers. Replaces the whole row on update, so pass all values; pass "" for an empty one. Not allowed in BDD (Gherkin) projects: edit the Examples table in the test description',
    },
    branch: {
      ...branchParam(['list', 'get', 'create', 'update', 'delete', 'clear']).branch,
      description:
        'Branch slug; omit or pass "main" for main. The first change to a main-only test copies its rows into the branch with new IDs: use those IDs afterwards. Requires the branches feature.',
    },
    ...paginationParams(['list']),
    count: {
      commands: ['list'],
      type: 'boolean',
      description: 'Return only metadata with the total count instead of the rows',
    },
  },
};

export const EXAMPLES_TOOL = buildEntityTool(EXAMPLES_TOOL_SPEC);
