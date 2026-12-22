import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestomatioApiClient } from '../src/api/testomatio-client.js';
import { ToolRegistry } from '../src/mcp/tool-registry.js';
import { APPROVALS_TOOL, APPROVALS_TOOL_SPEC } from '../src/mcp/definitions/approvals.js';
import { selectTools } from '../src/mcp/tool-profiles.js';

const silentLogger = {
  error() {},
  warn() {},
  info() {},
  debug() {},
};

const PROJECT_ID = 'approvals-project';
const TOKEN = 'tstmt_approvals_test_token';
const TARGET_KEYS = ['test_id', 'suite_id', 'run_id', 'branch_id', 'plan_id'];

// Minimal fake of the Approvals API as documented in /api/v2/openapi.json:
// strict about the target, status_event values, session header and the plan gate.
function createApprovalsBackend() {
  const requests = [];
  const state = { planMissing: false, requireWrapped: false, approvals: [], nextId: 1 };

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let body = raw ? JSON.parse(raw) : undefined;
      requests.push({
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        body,
        headers: req.headers,
      });

      const reply = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(status === 204 ? '' : JSON.stringify(payload));
      };

      const prefix = `/api/v2/${PROJECT_ID}`;
      if (req.headers.authorization !== `Bearer ${TOKEN}`) {
        return reply(401, { error: 'Unauthorized' });
      }
      if (url.pathname === `${prefix}/sessions` && req.method === 'POST') {
        return reply(201, { data: { hash: 'session-hash-1' } });
      }
      // Like a Rails strong-params controller that requires the nested `approval` key:
      // exercises the flat → wrapped fallback in payloads.js.
      const isApprovalMutation =
        ['POST', 'PUT'].includes(req.method) && url.pathname.startsWith(`${prefix}/approvals`);
      if (state.requireWrapped && isApprovalMutation) {
        if (!body?.approval) {
          return reply(422, { error: 'param is missing or the value is empty: approval' });
        }
        body = body.approval;
      }
      if (state.planMissing && url.pathname.startsWith(`${prefix}/approvals`)) {
        return reply(403, { error: 'Approvals is not available in your subscription plan' });
      }
      if (url.pathname === `${prefix}/approvals` && req.method === 'GET') {
        const { status, reviewer, page, per_page: perPage } = url.searchParams;
        const data = state.approvals.filter(
          (item) => (!status || item.status === status) && (!reviewer || reviewer === 'me' || item.reviewer === reviewer)
        );
        return reply(200, {
          data,
          meta: {
            total: data.length,
            page: Number(page || 1),
            per_page: Number(perPage || 10),
            approval_status: 'requested',
            can_request_review: true,
            can_review: true,
          },
        });
      }
      if (url.pathname === `${prefix}/approvals` && req.method === 'POST') {
        if (!req.headers['x-session-hash']) {
          return reply(400, { error: 'X-Session-Hash is required' });
        }
        const targets = TARGET_KEYS.filter((key) => body[key]);
        if (targets.length !== 1) {
          return reply(422, { error: 'exactly one target is required' });
        }
        if (body.status_event && !['approve', 'reject'].includes(body.status_event)) {
          return reply(422, { error: 'status_event must be approve or reject' });
        }
        const reviewers = body.status_event ? [null] : body.reviewers || (body.reviewer ? [body.reviewer] : [null]);
        const decidedStatus = { approve: 'approved', reject: 'rejected' };
        const created = reviewers.map((reviewer) => ({
          id: state.nextId++,
          status: body.status_event ? decidedStatus[body.status_event] : 'requested',
          reviewer,
          requested_by: 'owner@testomat.io',
          resolved_by: body.status_event ? 'owner@testomat.io' : null,
          comment: body.comment ?? null,
          requested_at: '2026-12-22T10:00:00Z',
          resolved_at: null,
          resource_type: targets[0].replace('_id', ''),
          resource_id: body[targets[0]],
        }));
        state.approvals.push(...created);
        return reply(
          201,
          body.status_event
            ? { data: created[0], meta: { approval_status: created[0].status } }
            : { data: created, meta: { approval_status: 'requested' } }
        );
      }

      const item = url.pathname.match(new RegExp(`^${prefix}/approvals/(\\d+)$`));
      if (item && req.method === 'PUT') {
        if (!['approve', 'reject', 'request', 'withdraw'].includes(body?.status_event)) {
          return reply(422, { error: 'status_event must be approve, reject, request or withdraw' });
        }
        const approval = state.approvals.find((entry) => entry.id === Number(item[1]));
        if (!approval) {
          return reply(404, { error: 'Not Found' });
        }
        const decidedStatus = { approve: 'approved', reject: 'rejected' };
        const decided = Boolean(decidedStatus[body.status_event]);
        approval.status = decided ? decidedStatus[body.status_event] : 'requested';
        approval.resolved_by = decided ? 'owner@testomat.io' : null;
        approval.comment = body.comment ?? null;
        return reply(200, { data: approval, meta: { approval_status: approval.status } });
      }
      if (item && req.method === 'DELETE') {
        state.approvals = state.approvals.filter((entry) => entry.id !== Number(item[1]));
        return reply(204);
      }
      if (['tests', 'suites', 'plans', 'runs'].some((resource) => url.pathname === `${prefix}/${resource}`)) {
        return reply(200, { data: [], meta: { total: 0, page: 1, per_page: 10 } });
      }
      return reply(404, { error: 'Not Found' });
    });
  });

  return { server, requests, state };
}

describe('approvals over HTTP', () => {
  let backend;
  let baseUrl;
  let registry;

  beforeAll(async () => {
    backend = createApprovalsBackend();
    await new Promise((resolve) => backend.server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${backend.server.address().port}`;
  });

  afterAll(async () => {
    await registry?.apiClient.stopSession();
    await new Promise((resolve) => backend.server.close(resolve));
  });

  function createRegistry() {
    const apiClient = new TestomatioApiClient({ baseUrl, projectId: PROJECT_ID, token: TOKEN, logger: silentLogger });
    return new ToolRegistry({ config: { projectId: PROJECT_ID, baseUrl }, apiClient, logger: silentLogger });
  }

  async function resultOf(name, args) {
    const response = await registry.execute(name, args);
    return JSON.parse(response.content[0].text);
  }

  const lastRequest = (method, path) => backend.requests.filter((r) => r.method === method && r.path === path).at(-1);

  it('runs the request → approve → dismiss cycle against the API contract', async () => {
    registry = createRegistry();

    const created = await resultOf('approvals', {
      command: 'create',
      test_id: 'be779025',
      reviewers: ['qa@testomat.io', 'lead@testomat.io'],
      comment: 'Please review',
    });
    expect(created.data).toHaveLength(2);
    expect(created.data[0]).toMatchObject({
      status: 'requested',
      reviewer: 'qa@testomat.io',
      resource_type: 'test',
      resource_id: 'be779025',
    });
    expect(created.meta.approval_status).toBe('requested');
    const approvalsPath = `/api/v2/${PROJECT_ID}/approvals`;
    const post = lastRequest('POST', approvalsPath);
    expect(post.body).toEqual({ test_id: 'be779025', reviewers: ['qa@testomat.io', 'lead@testomat.io'], comment: 'Please review' });
    expect(post.headers['x-session-hash']).toBe('session-hash-1');

    const listed = await resultOf('approvals', { command: 'list', status: 'requested', reviewer: 'me' });
    expect(listed.data).toHaveLength(2);
    expect(listed.meta).toMatchObject({ approval_status: 'requested', can_review: true });
    const get = lastRequest('GET', approvalsPath);
    expect(get.query).toEqual({ status: 'requested', reviewer: 'me' });
    expect(get.headers['x-session-hash']).toBeUndefined();

    const approved = await resultOf('approvals', {
      command: 'update',
      approval_id: created.data[0].id,
      status_event: 'approve',
      comment: 'LGTM',
    });
    expect(approved.data).toMatchObject({ id: created.data[0].id, status: 'approved', resolved_by: 'owner@testomat.io', comment: 'LGTM' });
    const put = lastRequest('PUT', `${approvalsPath}/${created.data[0].id}`);
    expect(put.body).toEqual({ status_event: 'approve', comment: 'LGTM' });
    expect(put.headers['x-session-hash']).toBe('session-hash-1');

    const dismissed = await resultOf('approvals', { command: 'delete', approval_id: created.data[1].id });
    expect(dismissed).toEqual({});
    expect(lastRequest('DELETE', `${approvalsPath}/${created.data[1].id}`).headers['x-session-hash']).toBe('session-hash-1');
    expect(backend.state.approvals.map((item) => item.id)).toEqual([created.data[0].id]);
  });

  it('saves the own review through create with status_event', async () => {
    const reviewed = await resultOf('approvals', { command: 'create', suite_id: 'f0e1d2c3', status_event: 'reject', comment: 'Needs work' });

    expect(reviewed.data).toMatchObject({ status: 'rejected', resource_type: 'suite', resource_id: 'f0e1d2c3', resolved_by: 'owner@testomat.io' });
    expect(lastRequest('POST', `/api/v2/${PROJECT_ID}/approvals`).body).toEqual({
      suite_id: 'f0e1d2c3',
      status_event: 'reject',
      comment: 'Needs work',
    });
  });

  it('re-requests and withdraws through update', async () => {
    const approvalId = backend.state.approvals[0].id;

    const reRequested = await resultOf('approvals', { command: 'update', approval_id: approvalId, status_event: 'request' });
    expect(reRequested.data).toMatchObject({ status: 'requested', resolved_by: null });

    const withdrawn = await resultOf('approvals', { command: 'update', approval_id: approvalId, status_event: 'withdraw' });
    expect(withdrawn.data.status).toBe('requested');
    expect(lastRequest('PUT', `/api/v2/${PROJECT_ID}/approvals/${approvalId}`).body).toEqual({ status_event: 'withdraw' });
  });

  it('retries with a wrapped body when the backend requires the approval key', async () => {
    backend.state.requireWrapped = true;
    try {
      const created = await resultOf('approvals', { command: 'create', test_id: 'be779025', reviewer: 'qa@testomat.io' });
      expect(created.data[0]).toMatchObject({ status: 'requested', reviewer: 'qa@testomat.io' });

      const posts = backend.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/approvals')).slice(-2);
      expect(posts[0].body).toMatchObject({ test_id: 'be779025', reviewer: 'qa@testomat.io' });
      expect(posts[0].body.approval).toBeUndefined();
      expect(posts[1].body).toEqual({ approval: { test_id: 'be779025', reviewer: 'qa@testomat.io' } });

      const resolved = await resultOf('approvals', { command: 'update', approval_id: created.data[0].id, status_event: 'approve' });
      expect(resolved.data.status).toBe('approved');
      const puts = backend.requests.filter((r) => r.method === 'PUT').slice(-2);
      expect(puts[0].body).toEqual({ status_event: 'approve' });
      expect(puts[1].body).toEqual({ approval: { status_event: 'approve' } });
    } finally {
      backend.state.requireWrapped = false;
    }
  });

  it('propagates the missing-plan 403 with the backend message', async () => {
    backend.state.planMissing = true;
    try {
      const result = await resultOf('approvals', { command: 'list' });
      expect(result).toMatchObject({ status: 403, error: 'Request failed with status 403' });
      expect(result.details.error).toBe('Approvals is not available in your subscription plan');
    } finally {
      backend.state.planMissing = false;
    }
  });

  it('surfaces backend validation errors for an unknown approval id', async () => {
    const result = await resultOf('approvals', { command: 'update', approval_id: 999999, status_event: 'approve' });

    expect(result.status).toBe(404);
  });

  it('sends approval filters over the wire for tests/suites/plans and as filter[...] for runs', async () => {
    const filter = { command: 'list', approval_status: 'requested', approval_user: 7 };

    await resultOf('tests', filter);
    await resultOf('suites', filter);
    await resultOf('plans', filter);
    await resultOf('runs', filter);

    for (const resource of ['tests', 'suites', 'plans']) {
      const query = lastRequest('GET', `/api/v2/${PROJECT_ID}/${resource}`).query;
      expect(query.approval_status, resource).toBe('requested');
      expect(query.approval_user, resource).toBe('7');
    }
    const runsQuery = lastRequest('GET', `/api/v2/${PROJECT_ID}/runs`).query;
    expect(runsQuery['filter[approval_status]']).toBe('requested');
    expect(runsQuery['filter[approval_user]']).toBe('7');
    expect(runsQuery.approval_status).toBeUndefined();
  });

  it('advertises list without count/group_by and keeps only list in the read profile', () => {
    const properties = APPROVALS_TOOL.inputSchema.properties;
    expect(APPROVALS_TOOL.inputSchema.properties.command.enum).toEqual(Object.keys(APPROVALS_TOOL_SPEC.commands));
    expect(properties.verbose).toBeDefined();
    expect(properties.fields).toBeDefined();
    expect(properties.count).toBeUndefined();
    expect(properties.group_by).toBeUndefined();

    const [readOnly] = selectTools([APPROVALS_TOOL], 'read');
    expect(readOnly.inputSchema.properties.command.enum).toEqual(['list']);
    expect(readOnly.inputSchema.properties.count).toBeUndefined();
    expect(readOnly.inputSchema.properties.status_event).toBeUndefined();
    expect(readOnly.inputSchema.properties.status).toBeDefined();
  });
});
