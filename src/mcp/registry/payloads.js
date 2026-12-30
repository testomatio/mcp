import fs from 'node:fs/promises';
import path from 'node:path';

export const payloadMethods = {
  async createWrapped(resource, wrapperKey, payload, query = {}) {
    const wrappedBody = { [wrapperKey]: payload };
    try {
      return await this.apiClient.create(resource, payload, query);
    } catch (error) {
      if (!this.shouldRetryWrappedBody(error, wrapperKey)) {
        throw error;
      }
      return this.apiClient.create(resource, wrappedBody, query);
    }
  },

  async updateWrapped(resource, id, wrapperKey, payload, query = {}) {
    const wrappedBody = { [wrapperKey]: payload };
    try {
      return await this.apiClient.update(resource, id, payload, query);
    } catch (error) {
      if (!this.shouldRetryWrappedBody(error, wrapperKey)) {
        throw error;
      }
      return this.apiClient.update(resource, id, wrappedBody, query);
    }
  },

  async patchWrapped(resource, id, wrapperKey, payload, query = {}) {
    const wrappedBody = { [wrapperKey]: payload };
    try {
      return await this.apiClient.patch(resource, id, payload, query);
    } catch (error) {
      if (!this.shouldRetryWrappedBody(error, wrapperKey)) {
        throw error;
      }
      return this.apiClient.patch(resource, id, wrappedBody, query);
    }
  },

  async createRequirement(args = {}, query = {}) {
    const { files, ...payloadArgs } = args;
    const payload = this.buildRequirementPayload(payloadArgs);

    if (this.hasFiles(files)) {
      return this.apiClient.createMultipart(
        'requirements',
        await this.buildRequirementFormData(payload, files),
        query
      );
    }

    return this.createWrapped('requirements', 'requirement', payload, query);
  },

  async updateRequirement(requirementId, args = {}, query = {}) {
    const { files, ...payloadArgs } = args;
    const payload = this.buildRequirementPayload(payloadArgs);

    if (this.hasFiles(files)) {
      return this.apiClient.patchMultipart(
        'requirements',
        requirementId,
        await this.buildRequirementFormData(payload, files),
        query
      );
    }

    return this.patchWrapped('requirements', requirementId, 'requirement', payload, query);
  },

  hasFiles(files) {
    return Array.isArray(files) && files.length > 0;
  },

  async buildRequirementFormData(payload, files = []) {
    const formData = new FormData();

    Object.entries(payload).forEach(([key, value]) => {
      if (value === undefined || value === null) {
        return;
      }
      formData.append(key, typeof value === 'boolean' ? String(value) : value);
    });

    for (const filePath of files) {
      const resolvedPath = path.resolve(String(filePath));
      const data = await fs.readFile(resolvedPath);
      formData.append('files', new Blob([data]), path.basename(resolvedPath));
    }

    return formData;
  },

  buildTestPayload({
    title,
    suite_id: suiteId,
    description,
    emoji,
    priority,
    assigned_to: assignedTo,
    code,
    state,
    sync,
    link,
    examples_headers: examplesHeaders,
    examples,
  } = {}) {
    return {
      title,
      suite_id: suiteId,
      description,
      emoji,
      priority,
      assigned_to: assignedTo,
      code,
      state,
      sync,
      link,
      examples_headers: examplesHeaders,
      examples,
    };
  },

  buildSuitePayload({
    title,
    description,
    emoji,
    parent_id: parentId,
    file_type: fileType,
    assigned_to: assignedTo,
    file,
    children,
    link,
  } = {}) {
    return {
      title,
      description,
      emoji,
      parent_id: parentId,
      file_type: fileType,
      assigned_to: assignedTo,
      file,
      children,
      link,
    };
  },

  buildRunCreatePayload({
    title,
    description,
    plan_ids: planIds,
    kind,
    rungroup_id: rungroupId,
    env,
    assigned_to: assignedTo,
    assign_strategy: assignStrategy,
    test_ids: testIds,
    suite_ids: suiteIds,
    envs,
    link,
  } = {}) {
    return {
      title,
      description,
      plan_ids: planIds,
      kind,
      rungroup_id: rungroupId,
      env,
      assigned_to: assignedTo,
      assign_strategy: assignStrategy,
      test_ids: testIds,
      suite_ids: suiteIds,
      envs,
      link,
    };
  },

  buildRunUpdatePayload({
    title,
    description,
    kind,
    rungroup_id: rungroupId,
    env,
    status_event: statusEvent,
    assigned_to: assignedTo,
    assign_strategy: assignStrategy,
    test_ids: testIds,
    suite_ids: suiteIds,
    link,
  } = {}) {
    return {
      title,
      description,
      kind,
      rungroup_id: rungroupId,
      env,
      status_event: statusEvent,
      assigned_to: assignedTo,
      assign_strategy: assignStrategy,
      test_ids: testIds,
      suite_ids: suiteIds,
      link,
    };
  },

  async createRunWithFallback(args = {}, query = {}) {
    const payload = this.buildRunCreatePayload(args);
    try {
      return await this.apiClient.create('runs', payload, query);
    } catch (error) {
      if (!this.shouldRetryWrappedBody(error, 'run')) {
        throw error;
      }
      return this.apiClient.create('runs', { run: payload }, query);
    }
  },

  async updateRunWithFallback(runId, args = {}, query = {}) {
    const payload = this.buildRunUpdatePayload(args);
    try {
      return await this.apiClient.update('runs', runId, payload, query);
    } catch (error) {
      if (!this.shouldRetryWrappedBody(error, 'run')) {
        throw error;
      }
      return this.apiClient.update('runs', runId, { run: payload }, query);
    }
  },

  shouldRetryWrappedBody(error, wrapperKey) {
    if (!error || ![400, 422].includes(error.status)) {
      return false;
    }
    const payload = error.payload || {};
    const blob = JSON.stringify(payload).toLowerCase();
    const key = wrapperKey.toLowerCase();

    const mentionsMissingParam =
      blob.includes('param is missing') ||
      blob.includes('missing required') ||
      blob.includes('is required');

    return blob.includes(key) && mentionsMissingParam;
  },

  buildTestrunPayload({
    run_id: runId,
    test_id: testId,
    suite_id: suiteId,
    status,
    message,
    run_time: runTime,
    assigned_to: assignedTo,
    test_title: testTitle,
    automated,
  } = {}) {
    return {
      run_id: runId,
      test_id: testId,
      suite_id: suiteId,
      status,
      message,
      run_time: runTime,
      assigned_to: assignedTo,
      test_title: testTitle,
      automated,
    };
  },

  buildRungroupPayload({
    title,
    description,
    emoji,
    kind,
    pin,
    status,
    parent_id: parentId,
    children,
  } = {}) {
    return {
      title,
      description,
      emoji,
      kind,
      pin,
      status,
      parent_id: parentId,
      children,
    };
  },

  buildStepPayload({ title, description, link } = {}) {
    return {
      title,
      description,
      link,
    };
  },

  buildSnippetPayload({ title, description, link } = {}) {
    return {
      title,
      description,
      link,
    };
  },

  buildLabelPayload({ title, color, visibility, scope, field } = {}) {
    return {
      title,
      color,
      visibility,
      scope,
      field,
    };
  },

  buildPlanPayload({
    title,
    description,
    kind,
    hidden,
    as_manual: asManual,
    test_ids: testIds,
    suite_ids: suiteIds,
    tql,
    link,
  } = {}) {
    return {
      title,
      description,
      kind,
      hidden,
      as_manual: asManual,
      test_ids: testIds,
      suite_ids: suiteIds,
      tql,
      link,
    };
  },

  buildRequirementPayload({
    title,
    source_type: sourceType,
    description,
    details,
    active,
    global,
    confluence_url: confluenceUrl,
  } = {}) {
    return {
      title,
      source_type: sourceType,
      description,
      details,
      active,
      global,
      confluence_url: confluenceUrl,
    };
  },

  buildBranchPayload({ title } = {}) {
    return { title };
  },

  buildApprovalCreatePayload({
    test_id: testId,
    suite_id: suiteId,
    run_id: runId,
    branch_id: branchId,
    plan_id: planId,
    reviewers,
    reviewer,
    status_event: statusEvent,
    comment,
  } = {}) {
    return {
      test_id: testId,
      suite_id: suiteId,
      run_id: runId,
      branch_id: branchId,
      plan_id: planId,
      reviewers,
      reviewer,
      status_event: statusEvent,
      comment,
    };
  },

  buildApprovalResolvePayload({ status_event: statusEvent, comment } = {}) {
    return {
      status_event: statusEvent,
      comment,
    };
  },

  assertSingleApprovalTarget({
    test_id: testId,
    suite_id: suiteId,
    run_id: runId,
    branch_id: branchId,
    plan_id: planId,
  } = {}) {
    const targets = [testId, suiteId, runId, branchId, planId].filter(
      (value) => value !== undefined && value !== null && value !== ''
    );
    if (targets.length !== 1) {
      throw new Error('Provide exactly one of test_id, suite_id, run_id, branch_id, plan_id');
    }
  },

  async createApproval(args = {}, query = {}) {
    const payload = this.buildApprovalCreatePayload(args);
    this.assertSingleApprovalTarget(payload);
    return this.createWrapped('approvals', 'approval', payload, query);
  },

  async updateApproval(approvalId, args = {}, query = {}) {
    const payload = this.buildApprovalResolvePayload(args);
    this.pickRequiredArg(payload, 'status_event');
    return this.updateWrapped('approvals', approvalId, 'approval', payload, query);
  },
};
