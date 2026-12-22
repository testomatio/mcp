export const listingMethods = {
  listTests({
    page,
    per_page: perPage,
    tql,
    count,
    group_by: groupBy,
    slim,
    branch,
    approval_status: approvalStatus,
    approval_user: approvalUser,
  } = {}) {
    return this.apiClient.list('tests', {
      page,
      per_page: perPage,
      tql,
      count,
      group_by: groupBy,
      slim,
      branch,
      approval_status: approvalStatus,
      approval_user: approvalUser,
    });
  },

  listSuites({
    page,
    per_page: perPage,
    file_type: fileType,
    tag,
    labels,
    search_text: searchText,
    count,
    group_by: groupBy,
    slim,
    branch,
    approval_status: approvalStatus,
    approval_user: approvalUser,
  } = {}) {
    return this.apiClient.list('suites', {
      page,
      per_page: perPage,
      file_type: fileType,
      tag,
      labels,
      search_text: searchText,
      count,
      group_by: groupBy,
      slim,
      branch,
      approval_status: approvalStatus,
      approval_user: approvalUser,
    });
  },

  listRuns({
    page,
    per_page: perPage,
    tql,
    count,
    group_by: groupBy,
    slim,
    branch,
    approval_status: approvalStatus,
    approval_user: approvalUser,
  } = {}) {
    return this.apiClient.list('runs', {
      page,
      per_page: perPage,
      tql,
      count,
      group_by: groupBy,
      slim,
      branch,
      'filter[approval_status]': approvalStatus,
      'filter[approval_user]': approvalUser,
    });
  },

  listTestruns({
    page,
    per_page: perPage,
    run_id: runId,
    sort,
    order,
    test_ids: testIds,
    filter_status: filterStatus,
    filter_kind: filterKind,
    filter_user: filterUser,
    filter_priority: filterPriority,
    filter_substatus: filterSubstatus,
    filter_search: filterSearch,
    filter_message: filterMessage,
    filter_link: filterLink,
    filter_finished_at_date_range: filterFinishedAtDateRange,
    tags,
    labels,
    envs,
    rungroups,
    defects,
    count,
    group_by: groupBy,
    slim,
  } = {}) {
    return this.apiClient.list('testruns', {
      page,
      per_page: perPage,
      run_id: runId,
      sort,
      order,
      test_ids: Array.isArray(testIds) ? testIds.join(',') : testIds,
      'filter[status]': filterStatus,
      'filter[kind]': filterKind,
      'filter[user]': filterUser,
      'filter[priority]': filterPriority,
      'filter[substatus]': filterSubstatus,
      'filter[search]': filterSearch,
      'filter[message]': filterMessage,
      'filter[link]': filterLink,
      'filter[finished_at_date_range]': filterFinishedAtDateRange,
      tags: Array.isArray(tags) ? tags.join(',') : tags,
      labels: Array.isArray(labels) ? labels.join(',') : labels,
      envs: Array.isArray(envs) ? envs.join(',') : envs,
      rungroups: Array.isArray(rungroups) ? rungroups.join(',') : rungroups,
      defects,
      count,
      group_by: groupBy,
      slim,
    });
  },

  listRungroups({ page, per_page: perPage, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('rungroups', { page, per_page: perPage, count, group_by: groupBy, slim });
  },

  listSteps({ page, per_page: perPage, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('steps', { page, per_page: perPage, count, group_by: groupBy, slim });
  },

  listSnippets({ page, per_page: perPage, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('snippets', { page, per_page: perPage, count, group_by: groupBy, slim });
  },

  listLabels({ page, per_page: perPage, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('labels', { page, per_page: perPage, count, group_by: groupBy, slim });
  },

  listPlans({
    page,
    per_page: perPage,
    kind,
    hidden,
    labels,
    search_text: searchText,
    count,
    group_by: groupBy,
    slim,
    approval_status: approvalStatus,
    approval_user: approvalUser,
  } = {}) {
    return this.apiClient.list('plans', {
      page,
      per_page: perPage,
      kind,
      hidden,
      'labels[]': labels,
      search_text: searchText,
      count,
      group_by: groupBy,
      slim,
      approval_status: approvalStatus,
      approval_user: approvalUser,
    });
  },

  listRequirements({ page, per_page: perPage, source, scope, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('requirements', { page, per_page: perPage, source, scope, count, group_by: groupBy, slim });
  },

  listMilestones({ page, per_page: perPage, type, status, count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('milestones', { page, per_page: perPage, type, status, count, group_by: groupBy, slim });
  },

  listTags({ count, group_by: groupBy, slim } = {}) {
    return this.apiClient.list('tags', { count, group_by: groupBy, slim });
  },

  listBranches({
    page,
    per_page: perPage,
    filter_state: filterState,
    filter_title: filterTitle,
    count,
    group_by: groupBy,
    slim,
  } = {}) {
    return this.apiClient.list('branches', {
      page,
      per_page: perPage,
      'filter[state]': filterState,
      'filter[title]': filterTitle,
      count,
      group_by: groupBy,
      slim,
    });
  },

  // The approvals endpoint has no slim/count/group_by params; only documented filters are forwarded.
  listApprovals({
    page,
    per_page: perPage,
    test_id: testId,
    suite_id: suiteId,
    run_id: runId,
    branch_id: branchId,
    status,
    reviewer,
  } = {}) {
    return this.apiClient.list('approvals', {
      page,
      per_page: perPage,
      test_id: testId,
      suite_id: suiteId,
      run_id: runId,
      branch_id: branchId,
      status,
      reviewer,
    });
  },

  getTagByTitle(tagId) {
    return this.apiClient.get('tags', tagId);
  },

  searchTags({ tag_id: tagId, query } = {}) {
    const resolvedTag = tagId || query;
    if (!resolvedTag) {
      throw new Error('Provide "tag_id" or "query" for tags_search.');
    }
    return this.getTagByTitle(resolvedTag);
  },
};
