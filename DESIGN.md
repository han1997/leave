# Design

## Overview
请销假及外出报备小程序采用克制的政企办公产品风格。视觉目标是清晰、稳定、可信，不用重装饰干扰流程判断。移动端页面以单列布局、明确分区和高可读状态标签为核心。

## Color
- Background: `#f4f7fb`，冷调浅灰蓝，承载移动端长时间阅读。
- Panel: `#ffffff`，用于表单、详情、列表容器。
- Text strong: `#1d2a3a`，标题和关键数据。
- Text mid: `#5e6b7c`，说明文字和次级信息。
- Primary: `#1f7a6a`，仅用于主操作、通过按钮和开关。
- Line: `#d8e0ea`，用于容器边界和信息分隔。
- Danger: `#c24747`，用于驳回和错误状态。

## Typography
使用系统中文无衬线字体栈：`PingFang SC`, `Hiragino Sans GB`, `Microsoft YaHei`, sans-serif。标题 36rpx/700，分区标题 28rpx/600，正文和字段 24-28rpx，保证小屏可读。

## Layout
移动端采用 24rpx 页面边距，核心内容以 `panel` 分区承载。首页三大入口垂直排列；列表页采用一条申请一块信息单元；详情页按“摘要、基础信息、审批链、日志、审批操作”顺序展开。

## Components
- Panel: 白底、24rpx 圆角、轻边框、低透明阴影。
- Status Tag: 审批中为蓝色，已通过为绿色，已驳回为红色。
- Form Control: 统一圆角边框输入框、picker、textarea。
- Action Buttons: 主按钮为绿色实底，次要按钮为绿色描边。

## Motion
不使用装饰动画。状态变化依赖微信原生 Toast 和按钮 loading，保障任务流不中断。

## Responsive
当前主要目标为微信小程序手机端。布局保持单列，宽度自适应不同手机屏幕；字段较多的日期区使用双列，其他信息保持单列以降低误读。
