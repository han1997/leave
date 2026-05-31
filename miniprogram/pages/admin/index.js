const { request } = require('../../utils/request');

const VIEW_TITLES = {
  dashboard: '看板',
  requests: '申请',
  users: '用户',
  departments: '部门',
  roles: '角色'
};

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'PENDING', label: '审批中' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已驳回' }
];

const TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: 'LEAVE', label: '请假' },
  { value: 'OUTBOUND_PERSONAL', label: '外出报备' },
  { value: 'OUTBOUND_WORK', label: '因公外出' }
];

const DEFAULT_ROLE_OPTIONS = [
  { value: 'ADMIN', label: '管理员' },
  { value: 'STAFF', label: '普通员工' },
  { value: 'DEPT_HEAD', label: '部门负责人' },
  { value: 'LEADER', label: '分管领导' },
  { value: 'BOSS', label: 'boss' }
];

function statusText(status) {
  const dict = {
    PENDING: '审批中',
    APPROVED: '已通过',
    REJECTED: '已驳回',
    CANCELLED: '已取消'
  };
  return dict[status] || status || '-';
}

function statusClass(status) {
  if (status === 'APPROVED') return 'tag-approved';
  if (status === 'REJECTED') return 'tag-rejected';
  return 'tag-pending';
}

function typeText(type) {
  const found = TYPE_OPTIONS.find((item) => item.value === type);
  return found ? found.label : type || '-';
}

function roleText(role, options = DEFAULT_ROLE_OPTIONS) {
  const found = options.find((item) => item.value === role);
  return found ? found.label : role || '-';
}

function activeText(active) {
  return active ? '启用' : '停用';
}

function activeClass(active) {
  return active ? 'tag-approved' : 'tag-rejected';
}

function userOptionLabel(user) {
  return `${user.displayName} (${user.username})`;
}

function buildUserOptions(users, role, emptyLabel) {
  return [
    { id: '', name: emptyLabel },
    ...users.filter((user) => user.isActive && user.role === role).map((user) => ({
      id: user.id,
      name: userOptionLabel(user)
    }))
  ];
}

function defaultRoleIndex() {
  return Math.max(0, DEFAULT_ROLE_OPTIONS.findIndex((item) => item.value === 'STAFF'));
}

Page({
  data: {
    activeView: 'dashboard',
    viewTitle: VIEW_TITLES.dashboard,
    tabs: [
      { value: 'dashboard', label: '看板', className: 'admin-tab admin-tab-active' },
      { value: 'requests', label: '申请', className: 'admin-tab' },
      { value: 'users', label: '用户', className: 'admin-tab' },
      { value: 'departments', label: '部门', className: 'admin-tab' },
      { value: 'roles', label: '角色', className: 'admin-tab' }
    ],
    isDashboard: true,
    isRequests: false,
    isUsers: false,
    isDepartments: false,
    isRoles: false,
    stats: {
      totalUsers: 0,
      totalDepartments: 0,
      totalRequests: 0,
      pendingRequests: 0
    },
    statusBars: [],
    typeBars: [],
    statusOptions: STATUS_OPTIONS,
    typeOptions: TYPE_OPTIONS,
    roleOptions: DEFAULT_ROLE_OPTIONS,
    roles: [],
    hasRoles: false,
    requestStatusIndex: 0,
    requestTypeIndex: 0,
    requestKeyword: '',
    requests: [],
    hasRequests: false,
    users: [],
    hasUsers: false,
    isEditingUser: false,
    departments: [],
    hasDepartments: false,
    departmentOptions: [{ id: '', name: '不绑定部门' }],
    leaderOptions: [{ id: '', name: '未配置分管领导' }],
    headOptions: [{ id: '', name: '未配置部门负责人' }],
    userForm: {
      id: '',
      username: '',
      displayName: '',
      role: 'STAFF',
      roleIndex: defaultRoleIndex(),
      departmentId: '',
      departmentIndex: 0,
      password: '',
      isActive: true
    },
    departmentForm: {
      id: '',
      name: '',
      leaderUserId: '',
      leaderIndex: 0,
      managerUserId: '',
      headIndex: 0
    },
    savingUser: false,
    savingDepartment: false,
    savingRoleCode: '',
    loading: false
  },

  onLoad() {
    this.initAdmin();
  },

  async initAdmin() {
    try {
      const me = await request('/api/me', 'GET');
      if (!me || me.role !== 'ADMIN') {
        wx.showToast({ title: '仅管理员可访问管理后台', icon: 'none' });
        wx.reLaunch({ url: '/pages/home/index' });
        return;
      }
      const app = getApp();
      app.globalData.user = me;
      wx.setStorageSync('user', me);
      await this.loadRoles();
      await this.loadDashboard();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  switchView(e) {
    const view = e.currentTarget.dataset.view;
    this.setData({
      activeView: view,
      viewTitle: VIEW_TITLES[view] || '管理后台',
      tabs: this.data.tabs.map((item) => ({
        ...item,
        className: item.value === view ? 'admin-tab admin-tab-active' : 'admin-tab'
      })),
      isDashboard: view === 'dashboard',
      isRequests: view === 'requests',
      isUsers: view === 'users',
      isDepartments: view === 'departments',
      isRoles: view === 'roles'
    });
    this.loadCurrentView();
  },

  loadCurrentView() {
    if (this.data.activeView === 'dashboard') {
      return this.loadDashboard();
    }
    if (this.data.activeView === 'requests') {
      return this.loadRequests();
    }
    if (this.data.activeView === 'users') {
      return this.loadUsersView();
    }
    if (this.data.activeView === 'departments') {
      return this.loadDepartmentsView();
    }
    return this.loadRolesView();
  },

  async loadRoles() {
    const roles = await request('/api/admin/roles', 'GET');
    this.setData({
      roles: roles.map((role) => ({
        ...role,
        inputValue: role.displayName,
        isSaving: false
      })),
      roleOptions: roles.map((role) => ({
        value: role.code,
        label: role.displayName
      })),
      hasRoles: roles.length > 0
    });
    return roles;
  },

  async loadDashboard() {
    this.setData({ loading: true });
    try {
      const stats = await request('/api/admin/stats', 'GET');
      this.setData({
        stats,
        statusBars: this.buildBars(stats.byStatus, statusText),
        typeBars: this.buildBars(stats.byType, typeText)
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  buildBars(rows, labeler) {
    const list = Array.isArray(rows) ? rows : [];
    const max = list.reduce((value, item) => Math.max(value, Number(item.count) || 0), 1);
    return list.map((item) => {
      const count = Number(item.count) || 0;
      return {
        label: labeler(item.status || item.type),
        count,
        width: `${Math.max(4, Math.round((count / max) * 100))}%`
      };
    });
  },

  onRequestKeywordInput(e) {
    this.setData({ requestKeyword: e.detail.value });
  },

  onRequestStatusChange(e) {
    this.setData({ requestStatusIndex: Number(e.detail.value) });
    this.loadRequests();
  },

  onRequestTypeChange(e) {
    this.setData({ requestTypeIndex: Number(e.detail.value) });
    this.loadRequests();
  },

  async loadRequests() {
    this.setData({ loading: true });
    try {
      const status = STATUS_OPTIONS[this.data.requestStatusIndex].value;
      const requestType = TYPE_OPTIONS[this.data.requestTypeIndex].value;
      const params = [];
      if (status) params.push(`status=${encodeURIComponent(status)}`);
      if (requestType) params.push(`requestType=${encodeURIComponent(requestType)}`);
      if (this.data.requestKeyword.trim()) {
        params.push(`keyword=${encodeURIComponent(this.data.requestKeyword.trim())}`);
      }
      const suffix = params.length ? `?${params.join('&')}` : '';
      const rows = await request(`/api/admin/requests${suffix}`, 'GET');
      this.setData({
        requests: rows.map((row) => ({
          ...row,
          requestTypeText: typeText(row.requestType),
          statusText: statusText(row.status),
          statusClass: statusClass(row.status),
          applicantDepartmentNameText: row.applicantDepartmentName || '-'
        })),
        hasRequests: rows.length > 0
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onSearchRequests() {
    this.loadRequests();
  },

  goRequestDetail(e) {
    wx.navigateTo({ url: `/pages/record-detail/index?id=${e.currentTarget.dataset.id}` });
  },

  async loadUsersView() {
    this.setData({ loading: true });
    try {
      const [users, departments] = await Promise.all([
        request('/api/admin/users', 'GET'),
        request('/api/admin/departments', 'GET')
      ]);
      await this.loadRoles();
      const departmentOptions = [
        { id: '', name: '不绑定部门' },
        ...departments.map((dept) => ({ id: dept.id, name: dept.name }))
      ];
      this.setData({
        users: users.map((user) => ({
          ...user,
          roleText: user.roleName || roleText(user.role, this.data.roleOptions),
          departmentNameText: user.departmentName || '-',
          leaderDepartmentNamesText: user.leaderDepartmentNames || '-',
          activeText: activeText(user.isActive),
          activeClass: activeClass(user.isActive)
        })),
        hasUsers: users.length > 0,
        departments,
        departmentOptions
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  resetUserForm() {
    this.setData({
      isEditingUser: false,
      userForm: {
        id: '',
        username: '',
        displayName: '',
        role: 'STAFF',
        roleIndex: Math.max(0, this.data.roleOptions.findIndex((item) => item.value === 'STAFF')),
        departmentId: '',
        departmentIndex: 0,
        password: '',
        isActive: true
      }
    });
  },

  editUser(e) {
    const id = Number(e.currentTarget.dataset.id);
    const user = this.data.users.find((item) => item.id === id);
    if (!user) return;
    const roleIndex = Math.max(0, this.data.roleOptions.findIndex((item) => item.value === user.role));
    const departmentIndex = Math.max(0, this.data.departmentOptions.findIndex((item) => item.id === user.departmentId));
    this.setData({
      isEditingUser: true,
      userForm: {
        id: user.id,
        username: user.username,
        displayName: user.displayName || '',
        role: user.role,
        roleIndex,
        departmentId: user.departmentId || '',
        departmentIndex,
        password: '',
        isActive: !!user.isActive
      }
    });
  },

  onUserUsernameInput(e) {
    this.setData({ 'userForm.username': e.detail.value });
  },

  onUserDisplayNameInput(e) {
    this.setData({ 'userForm.displayName': e.detail.value });
  },

  onUserPasswordInput(e) {
    this.setData({ 'userForm.password': e.detail.value });
  },

  onUserRoleChange(e) {
    const roleIndex = Number(e.detail.value);
    this.setData({
      'userForm.roleIndex': roleIndex,
      'userForm.role': this.data.roleOptions[roleIndex].value
    });
  },

  onUserDepartmentChange(e) {
    const departmentIndex = Number(e.detail.value);
    this.setData({
      'userForm.departmentIndex': departmentIndex,
      'userForm.departmentId': this.data.departmentOptions[departmentIndex].id
    });
  },

  onUserActiveChange(e) {
    this.setData({ 'userForm.isActive': !!e.detail.value });
  },

  async saveUser() {
    const form = this.data.userForm;
    if (!form.displayName.trim() || !form.role) {
      wx.showToast({ title: '请填写姓名和角色', icon: 'none' });
      return;
    }
    if (!form.id && (!form.username.trim() || !form.password)) {
      wx.showToast({ title: '新增用户需填写账号和密码', icon: 'none' });
      return;
    }
    const payload = {
      displayName: form.displayName.trim(),
      role: form.role,
      departmentId: form.departmentId || null,
      isActive: form.isActive
    };
    if (form.password) payload.password = form.password;
    if (!form.id) payload.username = form.username.trim();

    this.setData({ savingUser: true });
    try {
      if (form.id) {
        await request(`/api/admin/users/${form.id}`, 'PUT', payload);
      } else {
        await request('/api/admin/users', 'POST', payload);
      }
      wx.showToast({ title: '用户已保存', icon: 'success' });
      this.resetUserForm();
      await this.loadUsersView();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ savingUser: false });
    }
  },

  async loadDepartmentsView() {
    this.setData({ loading: true });
    try {
      const [departments, users] = await Promise.all([
        request('/api/admin/departments', 'GET'),
        request('/api/admin/users', 'GET')
      ]);
      this.setData({
        departments: departments.map((dept) => ({
          ...dept,
          headNameText: dept.headName || '-',
          leaderNameText: dept.leaderName || '-'
        })),
        hasDepartments: departments.length > 0,
        users,
        leaderOptions: buildUserOptions(users, 'LEADER', '未配置分管领导'),
        headOptions: buildUserOptions(users, 'DEPT_HEAD', '未配置部门负责人')
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  resetDepartmentForm() {
    this.setData({
      departmentForm: {
        id: '',
        name: '',
        leaderUserId: '',
        leaderIndex: 0,
        managerUserId: '',
        headIndex: 0
      }
    });
  },

  editDepartment(e) {
    const id = Number(e.currentTarget.dataset.id);
    const dept = this.data.departments.find((item) => item.id === id);
    if (!dept) return;
    const leaderIndex = Math.max(0, this.data.leaderOptions.findIndex((item) => item.id === dept.leaderUserId));
    const headIndex = Math.max(0, this.data.headOptions.findIndex((item) => item.id === dept.managerUserId));
    this.setData({
      departmentForm: {
        id: dept.id,
        name: dept.name,
        leaderUserId: dept.leaderUserId || '',
        leaderIndex,
        managerUserId: dept.managerUserId || '',
        headIndex
      }
    });
  },

  onDepartmentNameInput(e) {
    this.setData({ 'departmentForm.name': e.detail.value });
  },

  onDepartmentLeaderChange(e) {
    const leaderIndex = Number(e.detail.value);
    this.setData({
      'departmentForm.leaderIndex': leaderIndex,
      'departmentForm.leaderUserId': this.data.leaderOptions[leaderIndex].id
    });
  },

  onDepartmentHeadChange(e) {
    const headIndex = Number(e.detail.value);
    this.setData({
      'departmentForm.headIndex': headIndex,
      'departmentForm.managerUserId': this.data.headOptions[headIndex].id
    });
  },

  async saveDepartment() {
    const form = this.data.departmentForm;
    if (!form.name.trim()) {
      wx.showToast({ title: '请填写部门名称', icon: 'none' });
      return;
    }
    const payload = {
      name: form.name.trim(),
      leaderUserId: form.leaderUserId || null,
      managerUserId: form.managerUserId || null
    };

    this.setData({ savingDepartment: true });
    try {
      if (form.id) {
        await request(`/api/admin/departments/${form.id}`, 'PUT', payload);
      } else {
        const created = await request('/api/admin/departments', 'POST', { name: payload.name });
        if (payload.leaderUserId || payload.managerUserId) {
          await request(`/api/admin/departments/${created.id}`, 'PUT', payload);
        }
      }
      wx.showToast({ title: '部门已保存', icon: 'success' });
      this.resetDepartmentForm();
      await this.loadDepartmentsView();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ savingDepartment: false });
    }
  },

  async loadRolesView() {
    this.setData({ loading: true });
    try {
      await this.loadRoles();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onRoleNameInput(e) {
    const code = e.currentTarget.dataset.code;
    const value = e.detail.value;
    this.setData({
      roles: this.data.roles.map((role) => (
        role.code === code ? { ...role, inputValue: value } : role
      ))
    });
  },

  async saveRole(e) {
    const code = e.currentTarget.dataset.code;
    const role = this.data.roles.find((item) => item.code === code);
    if (!role || !role.inputValue.trim()) {
      wx.showToast({ title: '角色名称不能为空', icon: 'none' });
      return;
    }
    this.setData({
      savingRoleCode: code,
      roles: this.data.roles.map((item) => (
        item.code === code ? { ...item, isSaving: true } : item
      ))
    });
    try {
      await request(`/api/admin/roles/${code}`, 'PUT', {
        displayName: role.inputValue.trim()
      });
      wx.showToast({ title: '角色已保存', icon: 'success' });
      await this.loadRoles();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({
        savingRoleCode: '',
        roles: this.data.roles.map((item) => ({ ...item, isSaving: false }))
      });
    }
  },

  onRefresh() {
    this.loadCurrentView();
  },

  goPasswordChange() {
    wx.navigateTo({ url: '/pages/password-change/index' });
  },

  async onLogout() {
    try {
      await request('/api/logout', 'POST');
    } catch (err) {
      void err;
    } finally {
      const app = getApp();
      app.globalData.token = '';
      app.globalData.user = null;
      wx.removeStorageSync('token');
      wx.removeStorageSync('user');
      wx.reLaunch({ url: '/pages/login/index' });
    }
  }
});
