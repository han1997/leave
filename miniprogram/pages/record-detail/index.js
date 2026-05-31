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
  if (type === 'LEAVE') return '请假';
  if (type === 'OUTBOUND_PERSONAL') return '外出报备';
  return '因公外出';
}

function mapRole(role) {
  const dict = {
    DEPT_HEAD: '部门负责人',
    LEADER: '分管领导',
    BOSS: 'boss',
    HOST_DEPT_HEAD: '用人出差部门负责人',
    HOST_LEADER: '用人出差部门分管领导'
  };
  return dict[role] || role;
}

Page({
  data: {
    detail: null,
    comment: '',
    acting: false,
    canApprove: false,
    requestId: null
  },

  onLoad(options) {
    this.setData({ requestId: options.id });
    this.loadDetail();
  },

  async loadDetail() {
    try {
      const detail = await request(`/api/requests/${this.data.requestId}`, 'GET');
      const app = getApp();
      const me = app.globalData.user || wx.getStorageSync('user');
      const canApprove = detail.steps.some((step) => step.approverUserId === me.id && step.status === 'PENDING');
      this.setData({
        detail: {
          ...detail,
          requestTypeText: mapType(detail.requestType),
          statusText: mapStatus(detail.status).text,
          statusClass: mapStatus(detail.status).className,
          applicantDepartmentNameText: detail.applicantDepartmentName || '-',
          destinationText: detail.destination || '-',
          steps: detail.steps.map((step) => {
            const status = mapStatus(step.status);
            return {
              ...step,
              roleText: step.roleName || mapRole(step.role),
              statusText: status.text,
              statusClass: status.className,
              approverNameText: step.approverName || '-'
            };
          }),
          logs: detail.logs.map((log) => ({
            ...log,
            detailText: log.detail || ''
          }))
        },
        canApprove
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onCommentInput(e) {
    this.setData({ comment: e.detail.value });
  },

  async submitAction(action) {
    if (action === 'REJECT' && !this.data.comment.trim()) {
      wx.showToast({ title: '驳回时请填写意见', icon: 'none' });
      return;
    }
    this.setData({ acting: true });
    try {
      await request(`/api/requests/${this.data.requestId}/approve`, 'POST', {
        action,
        comment: this.data.comment
      });
      wx.showToast({ title: action === 'APPROVE' ? '已通过' : '已驳回', icon: 'success' });
      this.setData({ comment: '' });
      await this.loadDetail();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ acting: false });
    }
  },

  onApprove() {
    this.submitAction('APPROVE');
  },

  onReject() {
    this.submitAction('REJECT');
  }
});
