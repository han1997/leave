(function () {
  const TOKEN_KEY = 'leave_admin_token';
  const USER_KEY = 'leave_admin_user';

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: readStoredUser(),
    currentView: 'dashboard',
    users: [],
    departments: [],
    roles: []
  };

  const els = {};

  const viewTitles = {
    dashboard: '看板',
    requests: '申请记录',
    users: '用户管理',
    departments: '部门配置',
    roles: '角色配置'
  };

  const statusLabels = {
    PENDING: '审批中',
    APPROVED: '已通过',
    REJECTED: '已驳回',
    CANCELLED: '已取消'
  };

  const typeLabels = {
    LEAVE: '请假',
    OUTBOUND_PERSONAL: '外出报备',
    OUTBOUND_WORK: '因公外出'
  };

  const fallbackRoleLabels = {
    ADMIN: '管理员',
    BOSS: 'boss',
    LEADER: '分管领导',
    DEPT_HEAD: '部门负责人',
    STAFF: '普通员工'
  };

  function readStoredUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (err) {
      return null;
    }
  }

  function bindElements() {
    [
      'adminName',
      'appPanel',
      'departmentForm',
      'departmentHead',
      'departmentId',
      'departmentLeader',
      'departmentName',
      'departmentsTable',
      'departmentsView',
      'dashboardView',
      'loginBtn',
      'loginPanel',
      'loginPassword',
      'loginUsername',
      'logoutBtn',
      'togglePasswordBtn',
      'passwordForm',
      'oldPassword',
      'newPassword',
      'confirmPassword',
      'metricDepartments',
      'metricPending',
      'metricRequests',
      'metricUsers',
      'refreshBtn',
      'requestKeyword',
      'requestStatus',
      'requestType',
      'requestsTable',
      'requestsView',
      'resetDepartmentFormBtn',
      'resetUserFormBtn',
      'rolesList',
      'rolesView',
      'searchRequestsBtn',
      'statusBars',
      'toast',
      'typeBars',
      'userActive',
      'userDepartment',
      'userDisplayName',
      'userForm',
      'userId',
      'userPassword',
      'userRole',
      'userUsername',
      'usersTable',
      'usersView',
      'viewTitle'
    ].forEach((id) => {
      els[id] = document.getElementById(id);
    });
    els.navItems = Array.from(document.querySelectorAll('.nav-item'));
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function showToast(message, isError) {
    els.toast.textContent = message;
    els.toast.classList.toggle('error', !!isError);
    els.toast.classList.remove('hidden');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2600);
  }

  function roleLabel(role) {
    const found = state.roles.find((item) => item.code === role);
    return (found && found.displayName) || fallbackRoleLabels[role] || role;
  }

  function setButtonLoading(button, loading, text) {
    if (!button) {
      return;
    }
    if (loading) {
      button.dataset.label = button.textContent;
      button.textContent = text || '处理中';
      button.disabled = true;
      return;
    }
    button.textContent = button.dataset.label || button.textContent;
    button.disabled = false;
  }

  async function api(path, options = {}) {
    const headers = {
      Accept: 'application/json'
    };
    const requestOptions = {
      method: options.method || 'GET',
      headers
    };

    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      requestOptions.body = JSON.stringify(options.body);
    }

    const res = await fetch(path, requestOptions);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success) {
      if (res.status === 401) {
        clearSession();
        renderAuthState();
      }
      throw new Error(body.message || `请求失败(${res.status})`);
    }
    return body.data;
  }

  function saveSession(token, user) {
    state.token = token;
    state.user = user;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    state.token = '';
    state.user = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function renderAuthState() {
    const signedIn = !!state.token && !!state.user;
    els.loginPanel.classList.toggle('hidden', signedIn);
    els.appPanel.classList.toggle('hidden', !signedIn);
    els.adminName.textContent = signedIn
      ? `${state.user.displayName || state.user.username} (${state.user.roleName || roleLabel(state.user.role)})`
      : '未登录';
  }

  async function restoreSession() {
    if (!state.token) {
      renderAuthState();
      return;
    }
    try {
      const user = await api('/api/me');
      if (user.role !== 'ADMIN') {
        throw new Error('仅管理员账号可以进入后台');
      }
      saveSession(state.token, user);
      await loadRoles();
      renderAuthState();
      await loadCurrentView();
    } catch (err) {
      clearSession();
      renderAuthState();
      showToast(err.message, true);
    }
  }

  async function login() {
    const username = els.loginUsername.value.trim();
    const password = els.loginPassword.value;
    if (!username || !password) {
      showToast('请输入账号和密码', true);
      return;
    }

    setButtonLoading(els.loginBtn, true, '登录中');
    try {
      const data = await api('/api/login', {
        method: 'POST',
        body: { username, password }
      });
      if (data.user.role !== 'ADMIN') {
        throw new Error('仅管理员账号可以进入后台');
      }
      saveSession(data.token, data.user);
      await loadRoles();
      renderAuthState();
      await loadCurrentView();
      showToast('已登录后台');
    } catch (err) {
      clearSession();
      renderAuthState();
      showToast(err.message, true);
    } finally {
      setButtonLoading(els.loginBtn, false);
    }
  }

  async function logout() {
    try {
      if (state.token) {
        await api('/api/logout', { method: 'POST', body: {} });
      }
    } catch (err) {
      // Session may already be expired. Local logout should still complete.
    }
    clearSession();
    renderAuthState();
    showToast('已退出登录');
  }

  function togglePasswordForm() {
    els.passwordForm.classList.toggle('hidden');
    if (!els.passwordForm.classList.contains('hidden')) {
      els.oldPassword.focus();
    }
  }

  function resetPasswordForm() {
    els.passwordForm.reset();
    els.passwordForm.classList.add('hidden');
  }

  async function submitPassword(event) {
    event.preventDefault();
    const oldPassword = els.oldPassword.value;
    const newPassword = els.newPassword.value;
    const confirmPassword = els.confirmPassword.value;
    if (!oldPassword || !newPassword || !confirmPassword) {
      showToast('请填写完整密码信息', true);
      return;
    }
    if (newPassword.length < 6) {
      showToast('新密码至少 6 位', true);
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('两次输入的新密码不一致', true);
      return;
    }
    const button = els.passwordForm.querySelector('button[type="submit"]');
    setButtonLoading(button, true, '修改中');
    try {
      await api('/api/change-password', {
        method: 'POST',
        body: { oldPassword, newPassword }
      });
      clearSession();
      resetPasswordForm();
      renderAuthState();
      showToast('密码已修改，请重新登录');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  }

  function switchView(view) {
    state.currentView = view;
    els.viewTitle.textContent = viewTitles[view] || '看板';
    els.navItems.forEach((item) => {
      item.classList.toggle('active', item.dataset.view === view);
    });
    ['dashboard', 'requests', 'users', 'departments', 'roles'].forEach((name) => {
      els[`${name}View`].classList.toggle('hidden', name !== view);
    });
    loadCurrentView().catch((err) => showToast(err.message, true));
  }

  async function loadCurrentView() {
    if (!state.token) {
      return;
    }
    if (state.currentView === 'dashboard') {
      await loadDashboard();
    } else if (state.currentView === 'requests') {
      await loadRequests();
    } else if (state.currentView === 'users') {
      await loadUsersView();
    } else if (state.currentView === 'departments') {
      await loadDepartmentsView();
    } else if (state.currentView === 'roles') {
      await loadRolesView();
    }
  }

  async function loadRoles() {
    state.roles = await api('/api/admin/roles');
  }

  async function loadDashboard() {
    const stats = await api('/api/admin/stats');
    els.metricRequests.textContent = stats.totalRequests;
    els.metricPending.textContent = stats.pendingRequests;
    els.metricUsers.textContent = stats.totalUsers;
    els.metricDepartments.textContent = stats.totalDepartments;
    renderBars(els.statusBars, stats.byStatus, (item) => statusLabels[item.status] || item.status);
    renderBars(els.typeBars, stats.byType, (item) => typeLabels[item.type] || item.type);
  }

  function renderBars(container, items, labeler) {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 0) {
      container.innerHTML = '<div class="empty-cell">暂无数据</div>';
      return;
    }
    const max = Math.max(...list.map((item) => Number(item.count) || 0), 1);
    container.innerHTML = list.map((item) => {
      const count = Number(item.count) || 0;
      const width = Math.max(3, Math.round((count / max) * 100));
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span>${escapeHtml(labeler(item))}</span>
            <span>${count}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width: ${width}%"></div></div>
        </div>
      `;
    }).join('');
  }

  async function loadRequests() {
    const params = new URLSearchParams();
    if (els.requestKeyword.value.trim()) {
      params.set('keyword', els.requestKeyword.value.trim());
    }
    if (els.requestStatus.value) {
      params.set('status', els.requestStatus.value);
    }
    if (els.requestType.value) {
      params.set('requestType', els.requestType.value);
    }
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const rows = await api(`/api/admin/requests${suffix}`);
    renderRequests(rows);
  }

  function renderRequests(rows) {
    if (!rows.length) {
      els.requestsTable.innerHTML = '<tr><td class="empty-cell" colspan="6">暂无申请记录</td></tr>';
      return;
    }
    els.requestsTable.innerHTML = rows.map((row) => `
      <tr>
        <td>
          <div class="cell-main">${escapeHtml(row.requestCode)}</div>
          <div class="cell-sub">${escapeHtml(row.createdAt)}</div>
        </td>
        <td>
          <div class="cell-main">${escapeHtml(row.title)}</div>
          <div class="cell-sub">${escapeHtml(row.applicantDepartmentName || '-')}</div>
        </td>
        <td>${escapeHtml(row.applicantName)}</td>
        <td>${escapeHtml(typeLabels[row.requestType] || row.requestType)}</td>
        <td>${escapeHtml(row.startDate)} 至 ${escapeHtml(row.endDate)}</td>
        <td>${statusTag(row.status)}</td>
      </tr>
    `).join('');
  }

  async function loadUsersView() {
    const [users, departments, roles] = await Promise.all([
      api('/api/admin/users'),
      api('/api/admin/departments'),
      api('/api/admin/roles')
    ]);
    state.users = users;
    state.departments = departments;
    state.roles = roles;
    fillUserFormOptions();
    renderUsers(users);
  }

  function fillUserFormOptions() {
    els.userRole.innerHTML = state.roles.map((role) => (
      `<option value="${role.code}">${escapeHtml(role.displayName)}</option>`
    )).join('');
    els.userDepartment.innerHTML = [
      '<option value="">不绑定部门</option>',
      ...state.departments.map((dept) => `<option value="${dept.id}">${escapeHtml(dept.name)}</option>`)
    ].join('');
  }

  function renderUsers(users) {
    if (!users.length) {
      els.usersTable.innerHTML = '<tr><td class="empty-cell" colspan="7">暂无用户</td></tr>';
      return;
    }
    els.usersTable.innerHTML = users.map((user) => `
      <tr>
        <td>
          <div class="cell-main">${escapeHtml(user.username)}</div>
          <div class="cell-sub">${escapeHtml(user.createdAt || '')}</div>
        </td>
        <td>${escapeHtml(user.displayName)}</td>
        <td><span class="role-tag">${escapeHtml(user.roleName || roleLabel(user.role))}</span></td>
        <td>${escapeHtml(user.departmentName || '-')}</td>
        <td>${escapeHtml(user.leaderDepartmentNames || '-')}</td>
        <td>${user.isActive ? activeTag() : inactiveTag()}</td>
        <td>
          <button class="ghost small table-action" data-action="edit-user" data-id="${user.id}">编辑</button>
        </td>
      </tr>
    `).join('');
  }

  function resetUserForm() {
    els.userForm.reset();
    els.userId.value = '';
    els.userUsername.disabled = false;
    els.userActive.checked = true;
    if (els.userRole.options.length > 0) {
      els.userRole.value = 'STAFF';
    }
    if (els.userDepartment.options.length > 0) {
      els.userDepartment.value = '';
    }
  }

  function editUser(id) {
    const user = state.users.find((item) => item.id === id);
    if (!user) {
      return;
    }
    els.userId.value = user.id;
    els.userUsername.value = user.username;
    els.userUsername.disabled = true;
    els.userDisplayName.value = user.displayName || '';
    els.userRole.value = user.role;
    els.userDepartment.value = user.departmentId || '';
    els.userPassword.value = '';
    els.userActive.checked = !!user.isActive;
    els.userDisplayName.focus();
  }

  async function submitUser(event) {
    event.preventDefault();
    const id = els.userId.value;
    const payload = {
      displayName: els.userDisplayName.value.trim(),
      role: els.userRole.value,
      departmentId: els.userDepartment.value || null,
      isActive: els.userActive.checked
    };

    if (!payload.displayName || !payload.role) {
      showToast('请填写用户姓名和角色', true);
      return;
    }

    if (els.userPassword.value) {
      payload.password = els.userPassword.value;
    }

    const submitButton = els.userForm.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, '保存中');
    try {
      if (id) {
        await api(`/api/admin/users/${id}`, { method: 'PUT', body: payload });
      } else {
        payload.username = els.userUsername.value.trim();
        payload.password = els.userPassword.value;
        if (!payload.username || !payload.password) {
          throw new Error('新增用户必须填写账号和密码');
        }
        await api('/api/admin/users', { method: 'POST', body: payload });
      }
      resetUserForm();
      await loadUsersView();
      showToast('用户已保存');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitButton, false);
    }
  }

  async function loadDepartmentsView() {
    const [departments, users, roles] = await Promise.all([
      api('/api/admin/departments'),
      api('/api/admin/users'),
      api('/api/admin/roles')
    ]);
    state.departments = departments;
    state.users = users;
    state.roles = roles;
    fillDepartmentFormOptions();
    renderDepartments(departments);
  }

  async function loadRolesView() {
    await loadRoles();
    renderRoles();
  }

  function renderRoles() {
    if (!state.roles.length) {
      els.rolesList.innerHTML = '<div class="empty-cell">暂无角色</div>';
      return;
    }
    els.rolesList.innerHTML = state.roles.map((role) => `
      <form class="role-row" data-code="${escapeHtml(role.code)}">
        <div>
          <div class="cell-main">${escapeHtml(role.displayName)}</div>
          <div class="cell-sub">${escapeHtml(role.code)}</div>
        </div>
        <label>
          <span>显示名称</span>
          <input name="displayName" value="${escapeHtml(role.displayName)}" placeholder="例如：局长、校长">
        </label>
        <button class="primary small" type="submit">保存</button>
      </form>
    `).join('');
  }

  async function submitRole(event) {
    const form = event.target.closest('.role-row');
    if (!form) {
      return;
    }
    event.preventDefault();
    const code = form.dataset.code;
    const input = form.querySelector('input[name="displayName"]');
    const displayName = input.value.trim();
    if (!displayName) {
      showToast('角色名称不能为空', true);
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    setButtonLoading(button, true, '保存中');
    try {
      await api(`/api/admin/roles/${code}`, {
        method: 'PUT',
        body: { displayName }
      });
      await loadRolesView();
      renderAuthState();
      showToast('角色名称已保存');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  }

  function fillDepartmentFormOptions() {
    const leaders = state.users.filter((user) => user.isActive && user.role === 'LEADER');
    const heads = state.users.filter((user) => user.isActive && user.role === 'DEPT_HEAD');
    els.departmentLeader.innerHTML = buildUserOptions(leaders, '未配置分管领导');
    els.departmentHead.innerHTML = buildUserOptions(heads, '未配置部门负责人');
  }

  function buildUserOptions(users, emptyLabel) {
    return [
      `<option value="">${escapeHtml(emptyLabel)}</option>`,
      ...users.map((user) => `<option value="${user.id}">${escapeHtml(user.displayName)} (${escapeHtml(user.username)})</option>`)
    ].join('');
  }

  function renderDepartments(departments) {
    if (!departments.length) {
      els.departmentsTable.innerHTML = '<tr><td class="empty-cell" colspan="4">暂无部门</td></tr>';
      return;
    }
    els.departmentsTable.innerHTML = departments.map((dept) => `
      <tr>
        <td class="cell-main">${escapeHtml(dept.name)}</td>
        <td>${escapeHtml(dept.headName || '-')}</td>
        <td>${escapeHtml(dept.leaderName || '-')}</td>
        <td>
          <button class="ghost small table-action" data-action="edit-department" data-id="${dept.id}">编辑</button>
        </td>
      </tr>
    `).join('');
  }

  function resetDepartmentForm() {
    els.departmentForm.reset();
    els.departmentId.value = '';
    els.departmentLeader.value = '';
    els.departmentHead.value = '';
  }

  function editDepartment(id) {
    const dept = state.departments.find((item) => item.id === id);
    if (!dept) {
      return;
    }
    els.departmentId.value = dept.id;
    els.departmentName.value = dept.name || '';
    ensureOption(els.departmentLeader, dept.leaderUserId, dept.leaderName);
    ensureOption(els.departmentHead, dept.managerUserId, dept.headName);
    els.departmentLeader.value = dept.leaderUserId || '';
    els.departmentHead.value = dept.managerUserId || '';
    els.departmentName.focus();
  }

  function ensureOption(select, value, label) {
    if (!value || Array.from(select.options).some((option) => option.value === String(value))) {
      return;
    }
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = label || `用户 ${value}`;
    select.appendChild(option);
  }

  async function submitDepartment(event) {
    event.preventDefault();
    const id = els.departmentId.value;
    const payload = {
      name: els.departmentName.value.trim(),
      leaderUserId: els.departmentLeader.value || null,
      managerUserId: els.departmentHead.value || null
    };
    if (!payload.name) {
      showToast('请填写部门名称', true);
      return;
    }

    const submitButton = els.departmentForm.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, '保存中');
    try {
      if (id) {
        await api(`/api/admin/departments/${id}`, { method: 'PUT', body: payload });
      } else {
        const created = await api('/api/admin/departments', {
          method: 'POST',
          body: { name: payload.name }
        });
        if (payload.leaderUserId || payload.managerUserId) {
          await api(`/api/admin/departments/${created.id}`, { method: 'PUT', body: payload });
        }
      }
      resetDepartmentForm();
      await loadDepartmentsView();
      showToast('部门已保存');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitButton, false);
    }
  }

  function statusTag(status) {
    const className = String(status || '').toLowerCase();
    return `<span class="status-tag status-${className}">${escapeHtml(statusLabels[status] || status)}</span>`;
  }

  function activeTag() {
    return '<span class="status-tag status-active">启用</span>';
  }

  function inactiveTag() {
    return '<span class="status-tag status-inactive">停用</span>';
  }

  function bindEvents() {
    els.loginBtn.addEventListener('click', login);
    els.loginPassword.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        login();
      }
    });
    els.logoutBtn.addEventListener('click', logout);
    els.togglePasswordBtn.addEventListener('click', togglePasswordForm);
    els.passwordForm.addEventListener('submit', submitPassword);
    els.refreshBtn.addEventListener('click', () => {
      loadCurrentView()
        .then(() => showToast('已刷新'))
        .catch((err) => showToast(err.message, true));
    });
    els.searchRequestsBtn.addEventListener('click', () => {
      loadRequests().catch((err) => showToast(err.message, true));
    });
    els.requestKeyword.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        loadRequests().catch((err) => showToast(err.message, true));
      }
    });
    els.navItems.forEach((item) => {
      item.addEventListener('click', () => switchView(item.dataset.view));
    });

    els.userForm.addEventListener('submit', submitUser);
    els.resetUserFormBtn.addEventListener('click', resetUserForm);
    els.usersTable.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action="edit-user"]');
      if (button) {
        editUser(Number(button.dataset.id));
      }
    });

    els.departmentForm.addEventListener('submit', submitDepartment);
    els.resetDepartmentFormBtn.addEventListener('click', resetDepartmentForm);
    els.departmentsTable.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action="edit-department"]');
      if (button) {
        editDepartment(Number(button.dataset.id));
      }
    });
    els.rolesList.addEventListener('submit', submitRole);
  }

  function init() {
    bindElements();
    bindEvents();
    renderAuthState();
    resetUserForm();
    resetDepartmentForm();
    restoreSession();
  }

  init();
}());
