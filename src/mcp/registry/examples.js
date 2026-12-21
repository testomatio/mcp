import { backendSlimQuery, slimList } from '../list-projection.js';
import { encodePathParameter } from '../../core/path-segment.js';

export const exampleMethods = {
  registerExampleHandlers(handlers) {
    handlers.examples_list = async (args = {}) =>
      this.asText(
        slimList(
          await this.apiClient.list(this.examplesResource(args), {
            branch: args.branch,
            page: args.page,
            per_page: args.per_page,
            count: args.count,
            ...backendSlimQuery(args),
          }),
          { verbose: args.verbose, fields: args.fields, entity: 'examples' }
        )
      );

    handlers.examples_get = async (args = {}) =>
      this.asText(
        await this.apiClient.get(this.examplesResource(args), this.pickRequiredArg(args, 'example_id'), {
          branch: args.branch,
        })
      );

    handlers.examples_create = async (args = {}) =>
      this.asText(
        await this.apiClient.create(
          this.examplesResource(args),
          { title: args.title, data: this.pickRequiredArg(args, 'data') },
          { branch: args.branch }
        )
      );

    handlers.examples_update = async (args = {}) =>
      this.asText(
        await this.apiClient.update(
          this.examplesResource(args),
          this.pickRequiredArg(args, 'example_id'),
          { title: args.title, data: args.data },
          { branch: args.branch }
        )
      );

    handlers.examples_delete = async (args = {}) =>
      this.asText(
        await this.apiClient.delete(this.examplesResource(args), this.pickRequiredArg(args, 'example_id'), {
          branch: args.branch,
        })
      );

    handlers.examples_clear = async (args = {}) =>
      this.asText(await this.apiClient.delete(this.examplesResource(args), '', { branch: args.branch }));
  },

  examplesResource(args = {}) {
    return `tests/${encodePathParameter(this.pickRequiredArg(args, 'test_id'), 'Test ID')}/examples`;
  },
};
