const { request } = require('../../utils/request');

function mapRole(role) {
  const dict = {
    ADMIN: '管理员',
    BOSS: 'boss',
    LEADER: '分管领导',
    DEPT_HEAD: '部门负责人',
    STAFF: '普通员工'
  };
  return dict[role] || role || '-';
}

Page({
  data: {
    user: {},
    displayName: '-',
    departmentName: '未绑定部门',
    roleText: '',
    canApprove: false,
    isAdmin: false
  },

  onShow() {
    this.loadMe();
  },

  async loadMe() {
    try {
      const me = await request('/api/me', 'GET');
      const app = getApp();
      app.globalData.user = me;
      wx.setStorageSync('user', me);
      if (me.role === 'ADMIN') {
        wx.reLaunch({ url: '/pages/admin/index' });
        return;
      }
      this.setData({
        user: me,
        displayName: me.displayName || '-',
        departmentName: me.departmentName || '未绑定部门',
        roleText: me.roleName || mapRole(me.role),
        canApprove: ['DEPT_HEAD', 'LEADER', 'BOSS'].includes(me.role),
        isAdmin: me.role === 'ADMIN'
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  goApply() {
    wx.navigateTo({ url: '/pages/apply/index' });
  },

  goRecords() {
    wx.navigateTo({ url: '/pages/records/index' });
  },

  goApprovals() {
    wx.navigateTo({ url: '/pages/approve/index' });
  },

  goAdmin() {
    wx.navigateTo({ url: '/pages/admin/index' });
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
