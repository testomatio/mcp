// Multi-project mode: a general (account-level) token reaches every project the user
// belongs to, so the project is chosen per tool call via `project_id` instead of being
// fixed at startup. Tools that never touch a project keep their original schema.

export const PROJECT_ID_PARAM = {
  type: 'string',
  description:
    '(all) Project ID (public id or slug). Optional when the server has a default project; required otherwise.',
};

export const PROJECT_AGNOSTIC_TOOLS = new Set(['system_ping', 'tql_help']);

/**
 * Add the `project_id` param to every project-scoped tool. Tools are copied, never mutated,
 * so the single-project catalog stays byte-identical.
 */
export function withProjectParam(tools = []) {
  return tools.map((tool) => {
    if (PROJECT_AGNOSTIC_TOOLS.has(tool.name)) {
      return tool;
    }

    const properties = {};
    // Command-less singleton tools (project_info, analytics_*) have no `command` to keep first.
    if (tool.inputSchema.properties.command) {
      properties.command = tool.inputSchema.properties.command;
    }
    properties.project_id = PROJECT_ID_PARAM;

    for (const [key, schema] of Object.entries(tool.inputSchema.properties)) {
      if (key !== 'command') {
        properties[key] = schema;
      }
    }

    return {
      ...tool,
      inputSchema: { ...tool.inputSchema, properties },
    };
  });
}

/**
 * Pick the project for a tool call and strip `project_id` from the args handed to handlers,
 * which spread leftover args into API queries and payloads. Only called for project-scoped tools.
 */
export function resolveProjectArgs(toolName, args = {}, config = {}) {
  const { project_id: requestedProjectId, ...rest } = args;
  const projectId = normalize(requestedProjectId) || normalize(config.projectId);

  if (!projectId) {
    throw new Error(
      `project_id is required for ${toolName}: this token is not bound to a project. Pass project_id (public id or slug), or connect via /mcp/<project_id>.`
    );
  }

  return { projectId, args: rest };
}

function normalize(value) {
  return typeof value === 'string' ? value.trim() : '';
}
