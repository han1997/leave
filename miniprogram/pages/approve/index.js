const { request } = require('../../utils/request');

function mapType(type) {
  if (type === 'LEAVE') return '请假';
  if (type === 'OUTBOUND_PERSONAL') return '外出报备';
  return '因公外出';
}

Page({
  data: {
    records: []
  },

  onShow() {
    this.loadApprovals();
  },

  async loadApprovals() {
    try {
      const rows = await request('/api/approvals', 'GET');
      this.setData({
        records: rows.map((row) => ({
          ...row,
          requestTypeText: mapType(row.requestType),
          applicantDepartmentNameText: row.applicantDepartmentName || '-'
        }))
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onRefresh() {
    this.loadApprovals();
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/record-detail/index?id=${id}` });
  }
});
