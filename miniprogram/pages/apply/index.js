const { request } = require('../../utils/request');

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

Page({
  data: {
    submitting: false,
    typeIndex: 0,
    deptIndex: 0,
    isOutboundWork: false,
    isOutboundPersonal: false,
    showOutboundRules: false,
    hostDeptName: '请选择部门',
    typeOptions: [
      { value: 'LEAVE', label: '请假' },
      { value: 'OUTBOUND_PERSONAL', label: '外出报备（个人）' },
      { value: 'OUTBOUND_WORK', label: '因公外出（出差/培训）' }
    ],
    departments: [],
    form: {
      requestType: 'LEAVE',
      title: '',
      reason: '',
      destination: '',
      startDate: '',
      endDate: '',
      hostDeptId: null,
      returnHome: false,
      holidayFlag: false,
      leaveCounty: false,
      leaveCity: false
    }
  },

  async onLoad() {
    const today = new Date();
    const date = formatDate(today);
    this.setData({
      'form.startDate': date,
      'form.endDate': date
    });
    await this.loadDepartments();
  },

  async loadDepartments() {
    try {
      const departments = await request('/api/departments', 'GET');
      this.setData({
        departments,
        hostDeptName: departments.length ? departments[0].name : '请选择部门'
      });
      if (departments.length > 0) {
        this.setData({ 'form.hostDeptId': departments[0].id });
      }
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onTypeChange(e) {
    const idx = Number(e.detail.value);
    const selected = this.data.typeOptions[idx];
    const reset = {
      typeIndex: idx,
      'form.requestType': selected.value,
      'form.returnHome': false,
      'form.holidayFlag': false,
      'form.leaveCounty': false,
      'form.leaveCity': false,
      isOutboundWork: selected.value === 'OUTBOUND_WORK',
      isOutboundPersonal: selected.value === 'OUTBOUND_PERSONAL',
      showOutboundRules: selected.value !== 'LEAVE'
    };
    if (selected.value !== 'OUTBOUND_WORK') {
      reset['form.hostDeptId'] = null;
      reset.hostDeptName = '请选择部门';
    } else if (this.data.departments.length > 0) {
      reset['form.hostDeptId'] = this.data.departments[this.data.deptIndex].id;
      reset.hostDeptName = this.data.departments[this.data.deptIndex].name;
    }
    this.setData(reset);
  },

  onDeptChange(e) {
    const idx = Number(e.detail.value);
    const dept = this.data.departments[idx];
    this.setData({
      deptIndex: idx,
      'form.hostDeptId': dept ? dept.id : null,
      hostDeptName: dept ? dept.name : '请选择部门'
    });
  },

  onTitleInput(e) {
    this.setData({ 'form.title': e.detail.value });
  },

  onReasonInput(e) {
    this.setData({ 'form.reason': e.detail.value });
  },

  onDestinationInput(e) {
    this.setData({ 'form.destination': e.detail.value });
  },

  onStartChange(e) {
    this.setData({ 'form.startDate': e.detail.value });
  },

  onEndChange(e) {
    this.setData({ 'form.endDate': e.detail.value });
  },

  onReturnHomeChange(e) {
    this.setData({ 'form.returnHome': !!e.detail.value });
  },

  onHolidayChange(e) {
    this.setData({ 'form.holidayFlag': !!e.detail.value });
  },

  onLeaveCountyChange(e) {
    this.setData({ 'form.leaveCounty': !!e.detail.value });
  },

  onLeaveCityChange(e) {
    this.setData({ 'form.leaveCity': !!e.detail.value });
  },

  buildPayload() {
    const form = this.data.form;
    const payload = {
      requestType: form.requestType,
      title: form.title.trim(),
      reason: form.reason.trim(),
      destination: form.destination.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      returnHome: form.returnHome,
      holidayFlag: form.holidayFlag,
      leaveCounty: form.leaveCounty,
      leaveCity: form.leaveCity
    };
    if (form.requestType === 'OUTBOUND_WORK') {
      payload.hostDeptId = form.hostDeptId;
    }
    return payload;
  },

  async onSubmit() {
    const payload = this.buildPayload();
    if (!payload.title || !payload.reason || !payload.startDate || !payload.endDate) {
      wx.showToast({ title: '请填写完整信息', icon: 'none' });
      return;
    }
    if (payload.requestType === 'OUTBOUND_WORK' && !payload.hostDeptId) {
      wx.showToast({ title: '请选择用人出差部门', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      const requestData = await request('/api/requests', 'POST', payload);
      wx.showToast({ title: '提交成功', icon: 'success' });
      wx.navigateTo({
        url: `/pages/record-detail/index?id=${requestData.id}`
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
