function getAppInstance() {
  return getApp();
}

function request(path, method, data) {
  return new Promise((resolve, reject) => {
    const app = getAppInstance();
    const token = app.globalData.token || wx.getStorageSync('token') || '';

    wx.request({
      url: `${app.globalData.baseUrl}${path}`,
      method: method || 'GET',
      data: data || {},
      header: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : ''
      },
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && body.success) {
          resolve(body.data);
          return;
        }
        if (res.statusCode === 401) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('user');
          app.globalData.token = '';
          app.globalData.user = null;
          wx.reLaunch({ url: '/pages/login/index' });
        }
        reject(new Error(body.message || `请求失败(${res.statusCode})`));
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络请求失败'));
      }
    });
  });
}

module.exports = {
  request
};
