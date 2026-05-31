const REQUEST_TYPES = {
  LEAVE: 'LEAVE',
  OUTBOUND_PERSONAL: 'OUTBOUND_PERSONAL',
  OUTBOUND_WORK: 'OUTBOUND_WORK'
};

const APPROVER_ROLES = {
  DEPT_HEAD: 'DEPT_HEAD',
  LEADER: 'LEADER',
  BOSS: 'BOSS',
  HOST_DEPT_HEAD: 'HOST_DEPT_HEAD',
  HOST_LEADER: 'HOST_LEADER'
};

const USER_ROLES = {
  ADMIN: 'ADMIN',
  BOSS: 'BOSS',
  LEADER: 'LEADER',
  DEPT_HEAD: 'DEPT_HEAD',
  STAFF: 'STAFF'
};

const REQUEST_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED'
};

const STEP_STATUS = {
  WAITING: 'WAITING',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SKIPPED: 'SKIPPED'
};

function toStartOfDay(dateLike) {
  const d = new Date(dateLike);
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysInclusive(startDate, endDate) {
  const start = toStartOfDay(startDate);
  const end = toStartOfDay(endDate);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return diff + 1;
}

function isWeekend(dateLike) {
  const day = new Date(dateLike).getDay();
  return day === 0 || day === 6;
}

function containsWeekend(startDate, endDate) {
  const start = toStartOfDay(startDate);
  const end = toStartOfDay(endDate);
  const cursor = new Date(start);
  while (cursor.getTime() <= end.getTime()) {
    if (isWeekend(cursor)) {
      return true;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return false;
}

function buildLeaveFlow(ctx) {
  const steps = [];
  const isDeptHead = ctx.applicantRole === APPROVER_ROLES.DEPT_HEAD;
  const duration = daysInclusive(ctx.startDate, ctx.endDate);

  if (isDeptHead) {
    steps.push({ role: APPROVER_ROLES.LEADER, required: true, level: 1 });
    steps.push({ role: APPROVER_ROLES.BOSS, required: true, level: 2 });
    return steps;
  }

  if (duration <= 1) {
    steps.push({ role: APPROVER_ROLES.DEPT_HEAD, required: true, level: 1 });
    return steps;
  }

  if (duration <= 3) {
    steps.push({ role: APPROVER_ROLES.DEPT_HEAD, required: true, level: 1 });
    steps.push({ role: APPROVER_ROLES.LEADER, required: true, level: 2 });
    return steps;
  }

  steps.push({ role: APPROVER_ROLES.DEPT_HEAD, required: true, level: 1 });
  steps.push({ role: APPROVER_ROLES.LEADER, required: true, level: 2 });
  steps.push({ role: APPROVER_ROLES.BOSS, required: true, level: 3 });
  return steps;
}

function buildPersonalOutboundFlow(ctx) {
  const steps = [];
  const hasWeekend = containsWeekend(ctx.startDate, ctx.endDate);
  const mustReport = hasWeekend || !!ctx.holidayFlag;
  if (!mustReport) {
    return steps;
  }

  steps.push({ role: APPROVER_ROLES.DEPT_HEAD, required: true, level: 1 });
  if (!ctx.returnHome) {
    steps.push({ role: APPROVER_ROLES.LEADER, required: true, level: 2 });
  }
  return steps;
}

function buildWorkOutboundFlow(ctx) {
  const steps = [];
  if (ctx.leaveCity) {
    steps.push({ role: APPROVER_ROLES.HOST_DEPT_HEAD, required: true, level: 1 });
    steps.push({ role: APPROVER_ROLES.HOST_LEADER, required: true, level: 2 });
    steps.push({ role: APPROVER_ROLES.BOSS, required: true, level: 3 });
    return steps;
  }

  const duration = daysInclusive(ctx.startDate, ctx.endDate);
  if (ctx.leaveCounty && duration >= 2) {
    steps.push({ role: APPROVER_ROLES.HOST_DEPT_HEAD, required: true, level: 1 });
    steps.push({ role: APPROVER_ROLES.HOST_LEADER, required: true, level: 2 });
  }
  return steps;
}

function buildApprovalFlow(ctx) {
  if (ctx.requestType === REQUEST_TYPES.LEAVE) {
    return buildLeaveFlow(ctx);
  }
  if (ctx.requestType === REQUEST_TYPES.OUTBOUND_PERSONAL) {
    return buildPersonalOutboundFlow(ctx);
  }
  if (ctx.requestType === REQUEST_TYPES.OUTBOUND_WORK) {
    return buildWorkOutboundFlow(ctx);
  }
  throw new Error(`Unsupported request type: ${ctx.requestType}`);
}

module.exports = {
  REQUEST_TYPES,
  APPROVER_ROLES,
  USER_ROLES,
  REQUEST_STATUS,
  STEP_STATUS,
  daysInclusive,
  containsWeekend,
  buildApprovalFlow
};
