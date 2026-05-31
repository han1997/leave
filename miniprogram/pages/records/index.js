const { request } = require('../../utils/request');

function mapStatus(status) {
  if (status === 'APPROVED') {
    return { text: '已通过', className: 'tag-approved' };
  }
  if (status === 'REJECTED') {
    return { text: '已驳回', className: 'tag-rejected' };
  }
  if (status === 'WAITING') {
    return { text: '未到达', className: 'tag-waiting' };
  }
  if (status === 'SKIPPED') {
    return { text: '已跳过', className: 'tag-skipped' };
  }
  return { text: '审批中', className: 'tag-pending' };
}

function mapType(type) {
  if (type === 'LEAVE') {
    return '请假';
  }
  if (type === 'OUTBOUND_PERSONAL') {
    return '外出报备';
  }
  return '因公外出';
}

Page({
  data: {
    records: []
  },

  onShow() {
    this.loadRecords();
  },

  async loadRecords() {
    try {
      const rows = await request('/api/requests', 'GET');
      const records = rows.map((row) => {
        const status = mapStatus(row.status);
        return {
          ...row,
          requestTypeText: mapType(row.requestType),
          statusText: status.text,
          statusClass: status.className,
          hasDestination: !!row.destination
        };
      });
      this.setData({ records });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onRefresh() {
    this.loadRecords();
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/record-detail/index?id=${id}` });
  }
});
