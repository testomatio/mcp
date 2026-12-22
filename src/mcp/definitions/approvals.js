import { buildEntityTool } from './entity-tool.js';
import { paginationParams } from './params.js';

export const APPROVALS_TOOL_SPEC = {
  name: 'approvals',
  summary:
    'Manage review approvals on tests, suites, runs, branches and plans (/api/v2/{project_id}/approvals). Requires the Enterprise plan and the project setting approvals; otherwise the API returns 403.',
  // The approvals endpoint has no count/group_by params
  countGroupBy: false,
  commands: {
    list: 'List approvals (filter by item test_id/suite_id/run_id/branch_id, by status, by reviewer; status=requested with reviewer=me lists reviews awaiting you). When filtered to a single item, meta includes approval_status, can_request_review and can_review',
    create:
      "Request a review on an item (exactly one of test_id/suite_id/run_id/branch_id/plan_id; reviewers emails, or omit for an open request any eligible member can resolve). With status_event approve/reject saves the token owner's own review instead of requesting one (reviewers is ignored)",
    update: 'Approve, reject, re-request or withdraw an approval by ID (status_event required)',
    delete: 'Dismiss an approval request by ID (only the requester, the reviewer or a project manager can dismiss it)',
  },
  params: {
    approval_id: {
      commands: ['update', 'delete'],
      type: 'integer',
      description: 'Database ID of the approval (id from list)',
    },
    test_id: {
      commands: ['list', 'create'],
      type: 'string',
      description: 'list: filter by test; create: the test to request approval on',
    },
    suite_id: {
      commands: ['list', 'create'],
      type: 'string',
      description: 'list: filter by suite; create: the suite to request approval on',
    },
    run_id: {
      commands: ['list', 'create'],
      type: 'string',
      description: 'list: filter by run; create: the run to request approval on',
    },
    branch_id: {
      commands: ['list', 'create'],
      type: 'string',
      description: 'list: filter by branch slug; create: the branch slug to request approval on',
    },
    plan_id: {
      commands: ['create'],
      type: 'string',
      description: 'The plan to request approval on',
    },
    status: {
      commands: ['list'],
      type: 'string',
      enum: ['requested', 'approved', 'rejected'],
      description: 'Filter by reviewer row status',
    },
    reviewer: {
      commands: ['list', 'create'],
      type: 'string',
      description:
        'list: filter by reviewer email, or `me` for approvals the token owner can resolve; create: single reviewer email (alternative to reviewers)',
    },
    reviewers: {
      commands: ['create'],
      type: 'array',
      items: { type: 'string' },
      description:
        'Emails of project members to request approval from. Omit for an open request that any member with review permission (except the requester) can resolve.',
    },
    status_event: {
      commands: ['create', 'update'],
      type: 'string',
      enum: ['approve', 'reject', 'request', 'withdraw'],
      description:
        "create: approve/reject saves the token owner's own review instead of requesting one (not allowed for the item's author). update: approve/reject resolve the row, request re-requests it, withdraw takes back the token owner's own decision",
    },
    comment: {
      commands: ['create', 'update'],
      type: 'string',
      description: "Optional review comment posted to the item's comment thread",
    },
    ...paginationParams(['list']),
  },
};

export const APPROVALS_TOOL = buildEntityTool(APPROVALS_TOOL_SPEC);
