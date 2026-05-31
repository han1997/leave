const { request } = require('../../utils/request');

Page({
  data: {
    loading: false,
    form: {
      username: '',
      password: ''
    }
  },

  onLoad() {
    const token = wx.getStorageSync('token');
    const user = wx.getStorageSync('user');
    if (token && user) {
      const app = getApp();
      app.globalData.token = token;
      app.globalData.user = user;
      wx.reLaunch({ url: user.role === 'ADMIN' ? '/pages/admin/index' : '/pages/home/index' });
    }
  },

  onUsernameInput(e) {
    this.setData({ 'form.username': e.detail.value.trim() });
  },

  onPasswordInput(e) {
    this.setData({ 'form.password': e.detail.value });
  },

  async onLogin() {
    const { username, password } = this.data.form;
    if (!username || !password) {
      wx.showToast({ title: '请输入账号和密码', icon: 'none' });
      return;
    }
    this.setData({ loading: true });
    try {
      const data = await request('/api/login', 'POST', { username, password });
      const app = getApp();
      app.globalData.token = data.token;
      app.globalData.user = data.user;
      wx.setStorageSync('token', data.token);
      wx.setStorageSync('user', data.user);
      wx.showToast({ title: '登录成功', icon: 'success' });
      wx.reLaunch({ url: data.user.role === 'ADMIN' ? '/pages/admin/index' : '/pages/home/index' });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
