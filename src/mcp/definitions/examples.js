import { buildEntityTool } from './entity-tool.js';
import { branchParam, paginationParams } from './params.js';

export const EXAMPLES_TOOL_SPEC = {
  name: 'examples',
  summary:
    'Manage example rows of a parametrized test (/api/v2/{project_id}/tests/{test_id}/examples). Each row has `data`: parameter values positional to the test parameter headers (`examples_headers`, read them with tests get + with_examples, change them with tests update). Rows of BDD (Gherkin) projects are read-only: they are managed via the Examples table in the test description. With `branch`, changing rows of a main-only test first copies the test with its rows into the branch; the copied rows get new IDs, so use the IDs returned within the branch afterwards.',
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
        'Parameter values of the row in the order of the test parameter headers; must not have more values than headers. Replaces the whole row on update, so pass all values, not only changed ones. To leave a parameter empty, pass "" at its position: omitting a value shifts the following values to the wrong parameters.',
    },
    ...branchParam(['list', 'get', 'create', 'update', 'delete', 'clear']),
    ...paginationParams(['list']),
  },
};

export const EXAMPLES_TOOL = buildEntityTool(EXAMPLES_TOOL_SPEC);
