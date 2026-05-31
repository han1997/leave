const { request } = require('../../utils/request');

Page({
  data: {
    loading: false,
    form: {
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
    }
  },

  onOldPasswordInput(e) {
    this.setData({ 'form.oldPassword': e.detail.value });
  },

  onNewPasswordInput(e) {
    this.setData({ 'form.newPassword': e.detail.value });
  },

  onConfirmPasswordInput(e) {
    this.setData({ 'form.confirmPassword': e.detail.value });
  },

  async onSubmit() {
    const { oldPassword, newPassword, confirmPassword } = this.data.form;
    if (!oldPassword || !newPassword || !confirmPassword) {
      wx.showToast({ title: '请填写完整密码信息', icon: 'none' });
      return;
    }
    if (newPassword.length < 6) {
      wx.showToast({ title: '新密码至少 6 位', icon: 'none' });
      return;
    }
    if (newPassword !== confirmPassword) {
      wx.showToast({ title: '两次输入的新密码不一致', icon: 'none' });
      return;
    }

    this.setData({ loading: true });
    try {
      await request('/api/change-password', 'POST', {
        oldPassword,
        newPassword
      });
      const app = getApp();
      app.globalData.token = '';
      app.globalData.user = null;
      wx.removeStorageSync('token');
      wx.removeStorageSync('user');
      wx.showToast({ title: '密码已修改', icon: 'success' });
      wx.reLaunch({ url: '/pages/login/index' });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
