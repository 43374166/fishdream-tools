import React, { useState, useEffect } from 'react';
import { Avatar, Card, Tabs, Form, Button, Space, Descriptions, Spin, Notification, Popconfirm, Select, Tag } from '@douyinfe/semi-ui';
import { fetchGetUserProfile, fetchUpdateUserProfile, fetchChangePassword } from '@/api/System';
import { startQQBind, unbindQQ } from '@/api/Auth';
import AvatarUpload from '@/components/AvatarUpload';
import dayjs from 'dayjs';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { refreshMembershipStatus } from '@/store/membershipSlice';
import './index.scss';

// 响应式断点常量
const BREAKPOINT_MOBILE = 768;

const { TabPane } = Tabs;
const { Option } = Select;

interface MembershipBenefitRow {
  label: string;
  free: string;
  member: string;
}

interface MembershipBenefitGroup {
  id: string;
  index: string;
  title: string;
  description: string;
  rows: MembershipBenefitRow[];
}

const OTHER_AI_FEATURES: Array<{
  key: keyof Api.Membership.Features;
  label: string;
}> = [
  { key: 'contractDraftRequired', label: '合同 AI 起草' },
  { key: 'dataAnalysisAiRequired', label: '数据分析 AI' },
  { key: 'wechatArticleAiRequired', label: '公众号 AI 生成' },
  { key: 'pptAiRequired', label: 'PPT AI 生成' },
  { key: 'markdownAiRequired', label: 'Markdown AI 辅助' },
];

function qqBindErrorMessage(code: string) {
  switch (code) {
    case 'cancelled':
      return '已取消 QQ 绑定授权';
    case 'bound_other':
      return '该 QQ 已绑定其他账号，无法重复绑定';
    case 'has_other':
      return '当前账号已绑定其他 QQ，请先解绑后再绑定';
    case 'state':
      return 'QQ 绑定请求已失效，请重新发起';
    case 'config':
      return 'QQ 登录尚未配置或未启用，请联系管理员';
    case 'disabled':
      return '账号已停用，无法绑定 QQ';
    case 'qq':
      return 'QQ 授权失败，请稍后重试';
    default:
      return 'QQ 绑定失败，请稍后重试';
  }
}

function requestErrorMessage(error: unknown, fallback: string) {
  if (!error) return fallback;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || fallback;
}

const UserProfile: React.FC = () => {
  const dispatch = useDispatch();
  const { status: membership, loading: membershipLoading } = useSelector(
    (state: RootState) => state.membership
  );
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Api.User.UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'membership' || tab === 'account') return tab;
    return 'profile';
  });
  const [newPassword, setNewPassword] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const [qqBindingBusy, setQqBindingBusy] = useState(false);
  const membershipActive = Boolean(
    membership?.active || membership?.superadmin
  );
  const features = membership?.features;
  const auditQuotaText = (value: number | undefined) =>
    value === undefined
      ? '读取中'
      : value < 0
        ? '不限次数'
        : `${value} 次/月`;
  const projectLimitText = (value: number | undefined) =>
    value === undefined
      ? '读取中'
      : value < 0
        ? '不限数量'
        : value === 0
          ? '不能保存'
          : `${value} 个`;
  const retentionText = (value: number | undefined) =>
    value === undefined
      ? '读取中'
      : value < 0
        ? '长期保留'
        : value > 0
          ? `最近 ${value} 天`
          : '不保留';
  const dailyExportText = (value: number | undefined) =>
    value === undefined
      ? '读取中'
      : value === 0
        ? '不可导出'
        : `${value} 次/天`;
  const maxEdgeText = (value: number | undefined) =>
    value === undefined
      ? '读取中'
      : value === 0
        ? '原图最高画质'
        : `长边 ≤ ${value}px`;
  const watermarkText = (enabled: boolean | undefined) =>
    enabled === undefined ? '读取中' : enabled ? '添加水印' : '无水印';
  const zipText = (allowed: boolean | undefined) =>
    allowed === undefined
      ? '读取中'
      : allowed
        ? '支持 ZIP 打包'
        : '仅支持逐张下载';
  const benefitGroups: MembershipBenefitGroup[] = [
    {
      id: 'contract-audit',
      index: '01',
      title: '合同智能审计',
      description: '按月计算审计额度，扫描件、完整报告与记录保留按会员等级区分。',
      rows: [
        {
          label: '每月审计次数',
          free: auditQuotaText(features?.freeMonthlyAuditQuota),
          member: auditQuotaText(features?.memberMonthlyAuditQuota),
        },
        {
          label: '图片 / 扫描件审计',
          free: features?.imageAuditRequired ? '不支持' : '可用',
          member: '可用',
        },
        {
          label: '查看与下载完整报告',
          free: features?.fullReportRequired ? '不支持' : '可用',
          member: '可用',
        },
        {
          label: '审计记录保留',
          free: retentionText(features?.historyFreeRetentionDays),
          member: retentionText(features?.historyMemberRetentionDays),
        },
      ],
    },
    {
      id: 'photo-plan',
      index: '02',
      title: '故事感拍照策划',
      description: '自由填写主题、角色、服装、风格、场景与镜头，支持离线执行。',
      rows: [
        {
          label: '每月 AI 生成',
          free: auditQuotaText(features?.planFreeMonthlyAiQuota),
          member: auditQuotaText(features?.planMemberMonthlyAiQuota),
        },
        {
          label: '可保存项目',
          free: projectLimitText(features?.planFreeProjectLimit),
          member: projectLimitText(features?.planMemberProjectLimit),
        },
        {
          label: '本地模板生成',
          free: '不扣 AI 次数',
          member: '不扣 AI 次数',
        },
      ],
    },
    {
      id: 'video-plan',
      index: '03',
      title: '视频策划',
      description: 'AI 生成故事、机位、站位、表情、动作与角色台词。',
      rows: [
        {
          label: '每月 AI 生成',
          free: auditQuotaText(features?.videoPlanFreeMonthlyAiQuota),
          member: auditQuotaText(features?.videoPlanMemberMonthlyAiQuota),
        },
        {
          label: '可保存项目',
          free: projectLimitText(features?.videoPlanFreeProjectLimit),
          member: projectLimitText(features?.videoPlanMemberProjectLimit),
        },
        {
          label: '本地模板生成',
          free: '不扣 AI 次数',
          member: '不扣 AI 次数',
        },
      ],
    },
    {
      id: 'gadget-export',
      index: '04',
      title: '小工具高清导出',
      description: '适用于九宫格拼图、单张完整图与透明人物 PNG 导出。',
      rows: [
        {
          label: '每日导出次数',
          free: dailyExportText(features?.gadgetFreeDailyQuota),
          member: dailyExportText(features?.gadgetMemberDailyQuota),
        },
        {
          label: '最大输出画质',
          free: maxEdgeText(features?.gadgetFreeMaxLongEdge),
          member: maxEdgeText(features?.gadgetMemberMaxLongEdge),
        },
        {
          label: '导出水印',
          free: watermarkText(features?.gadgetFreeWatermarkEnabled),
          member: watermarkText(features?.gadgetMemberWatermarkEnabled),
        },
        {
          label: '九宫格打包',
          free: zipText(features?.gadgetFreeAllowZip),
          member: zipText(features?.gadgetMemberAllowZip),
        },
      ],
    },
  ];

  // 检测屏幕尺寸
  const checkScreenSize = () => {
    setIsMobile(window.innerWidth < BREAKPOINT_MOBILE);
  };

  // 获取用户信息
  const getUserProfile = async () => {
    try {
      setLoading(true);
      const { data, error } = await fetchGetUserProfile();
      if (!error && data) {
        setProfile(data);
      } else {
        Notification.error({ content: '获取用户信息失败' });
      }
    } catch (error) {
      Notification.error({ content: '获取用户信息失败' + error });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const bindResult = params.get('qq_bind');
    const bindError = params.get('qq_bind_error');
    if (bindResult || bindError) {
      if (bindResult === 'success') {
        Notification.success({ content: 'QQ 绑定成功，现在可以使用 QQ 登录当前账号' });
      } else {
        Notification.error({ content: qqBindErrorMessage(bindError || '') });
      }
      setActiveTab('account');
      params.delete('qq_bind');
      params.delete('qq_bind_error');
      params.delete('tab');
      const query = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}`
      );
    }

    getUserProfile();
    dispatch(refreshMembershipStatus() as any);

    // 初始化检测屏幕尺寸
    checkScreenSize();

    // 监听窗口大小变化
    window.addEventListener('resize', checkScreenSize);

    return () => {
      window.removeEventListener('resize', checkScreenSize);
    };
  }, [dispatch]);

  const handleBindQQ = async () => {
    if (qqBindingBusy) return;
    setQqBindingBusy(true);
    try {
      const response = await startQQBind();
      if (response.error || !response.data?.authorizeUrl) {
        throw response.error || new Error('获取 QQ 绑定授权地址失败');
      }
      window.location.assign(response.data.authorizeUrl);
    } catch (error) {
      Notification.error({
        content: requestErrorMessage(error, '发起 QQ 绑定失败，请稍后重试'),
      });
      setQqBindingBusy(false);
    }
  };

  const handleUnbindQQ = async () => {
    if (qqBindingBusy) return;
    setQqBindingBusy(true);
    try {
      const response = await unbindQQ();
      if (response.error || !response.data) {
        throw response.error || new Error('解绑 QQ 失败');
      }
      Notification.success({ content: 'QQ 已解绑' });
      await getUserProfile();
    } catch (error) {
      Notification.error({
        content: requestErrorMessage(error, '解绑 QQ 失败，请稍后重试'),
      });
    } finally {
      setQqBindingBusy(false);
    }
  };

  // 更新个人信息
  const handleUpdateProfile = async (values: any) => {
    try {
      values.birthday = values.birthday ? dayjs(values.birthday).format('YYYY-MM-DD') : null;
      const { error } = await fetchUpdateUserProfile(values);
      if (!error) {
        Notification.success({ content: '个人信息更新成功' });
        getUserProfile(); // 重新获取最新信息
      } else {
        Notification.error({ content: '个人信息更新失败' });
      }
    } catch (error) {
      Notification.error({ content: '个人信息更新失败' + error });
    }
  };

  const handlePwdChange = (value: string) => {
    setNewPassword(value);
  }

  // 修改密码
  const handleChangePassword = async (values: any) => {
    try {
      const { error } = await fetchChangePassword(values);
      if (!error) {
        Notification.success({ content: '密码修改成功' });
        // 清空密码表单
        const passwordForm = document.getElementById('password-form') as HTMLFormElement;
        if (passwordForm) passwordForm.reset();
      } else {
        Notification.error({ content: '密码修改失败' });
      }
    } catch (error) {
      Notification.error({ content: '密码修改失败' + error });
    }
  };

  // 头像上传成功回调
  const handleAvatarUploadSuccess = () => {
    getUserProfile(); // 重新获取最新信息
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!profile) {
    return <div>用户信息加载失败</div>;
  }

  return (
    <div style={{
      padding: isMobile ? '12px' : '20px',
      maxWidth: '1200px',
      margin: '0 auto'
    }}>
      <h1 style={{
        marginBottom: isMobile ? '16px' : '24px',
        fontSize: isMobile ? '20px' : '24px'
      }}>
        个人中心
      </h1>

      <div style={{
        display: isMobile ? 'flex' : 'grid',
        flexDirection: isMobile ? 'column' : 'row',
        gridTemplateColumns: isMobile ? '1fr' : '1fr 2fr',
        gap: isMobile ? '16px' : '24px'
      }}>
        {/* 基本信息卡片 */}
        <Card title="基本信息" style={{ height: 'fit-content' }}>
          <div className='flex flex-col items-center justify-center' style={{ textAlign: 'center', padding: '20px 0' }}>
            <AvatarUpload
              currentAvatar={profile.userInfo?.avatar}
              username={profile.userInfo?.nickname || profile.username}
              onUploadSuccess={handleAvatarUploadSuccess}
              size="large"
            />
          <h3 style={{ margin: isMobile ? '12px 0 6px' : '16px 0 8px', fontSize: isMobile ? '16px' : '18px' }}>
            {profile.userInfo?.nickname || profile.username}
          </h3>
          <p style={{ color: '#666', margin: 0, fontSize: isMobile ? '14px' : '16px' }}>{profile.email}</p>
        </div>

        <Descriptions
          data={[
            { key: '用户名', value: profile.username },
            { key: '手机号', value: profile.phone || '未设置' },
            {
              key: 'QQ 绑定',
              value: profile.qqBinding?.bound ? (
                <Tag color="blue" size="small">
                  已绑定
                </Tag>
              ) : (
                '未绑定'
              ),
            },
            { key: '状态', value: <Tag type='solid' color={profile.status === 1 ? 'green' : 'red'}>{profile.status === 1 ? '正常' : '禁用'}</Tag> },
            { key: '最后登录', value: profile.lastLoginTime || '从未登录' },
            { key: '注册时间', value: profile.createdAt },
          ]}
          size={isMobile ? 'small' : 'medium'}
        />
      </Card>

      {/* 功能卡片 */}
      <Card style={{ minHeight: isMobile ? 'auto' : '600px' }}>
          <Tabs activeKey={activeTab} onChange={setActiveTab}>
            <TabPane tab="修改个人信息" itemKey="profile">
              <Form
                onSubmit={handleUpdateProfile}
                style={{ maxWidth: '400px' }}
                initValues={{
                  email: profile.email || '',
                  phone: profile.phone || '',
                  nickname: profile.userInfo?.nickname || '',
                  gender: profile.userInfo?.gender || 0,
                  birthday: profile.userInfo?.birthday ? new Date(profile.userInfo.birthday) : null,
                  signature: profile.userInfo?.signature || ''
                }}
              >
                <Form.Input
                  field="email"
                  label="邮箱"
                  placeholder="请输入邮箱"
                  rules={[
                    { type: 'email', message: '请输入正确的邮箱格式' }
                  ]}
                />
                <Form.Input
                  field="phone"
                  label="手机号"
                  placeholder="请输入手机号"
                  rules={[
                    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号格式' }
                  ]}
                />
                <Form.Input
                  field="nickname"
                  label="昵称"
                  placeholder="请输入昵称"
                  maxLength={50}
                />
                <Form.Select
                  field="gender"
                  label="性别"
                  placeholder="请选择性别"
                >
                  <Option value={0}>未知</Option>
                  <Option value={1}>男</Option>
                  <Option value={2}>女</Option>
                </Form.Select>
                <Form.DatePicker
                  field="birthday"
                  label="生日"
                  placeholder="请选择生日"
                />
                <Form.TextArea
                  field="signature"
                  label="个性签名"
                  placeholder="请输入个性签名"
                  maxLength={255}
                  autosize
                />
                <Form.Slot>
                  <Space>
                    <Button htmlType="submit" type="primary">保存修改</Button>
                    <Button htmlType="reset">重置</Button>
                  </Space>
                </Form.Slot>
              </Form>
            </TabPane>

            <TabPane tab="修改密码" itemKey="password">
              <Form
                id="password-form"
                onSubmit={handleChangePassword}
                style={{ maxWidth: '400px' }}
              >
                <Form.Input
                  field="oldPassword"
                  label="旧密码"
                  placeholder="请输入旧密码"
                  mode="password"
                  rules={[
                    { required: true, message: '请输入旧密码' },
                    { min: 6, message: '密码长度不能少于6位' }
                  ]}
                />
                <Form.Input
                  field="newPassword"
                  label="新密码"
                  placeholder="请输入新密码"
                  mode="password"
                  onChange={handlePwdChange}
                  rules={[
                    { required: true, message: '请输入新密码' },
                    { min: 6, message: '密码长度不能少于6位' }
                  ]}
                />
                <Form.Input
                  field="confirmPassword"
                  label="确认新密码"
                  placeholder="请再次输入新密码"
                  mode="password"
                  rules={[
                    { required: true, message: '请确认新密码' },
                    {
                      validator: (_rule, value) => {
                        return value === newPassword;
                      },
                      message: '两次输入的密码不一致'
                    }
                  ]}
                />
                <Form.Slot>
                  <Space>
                    <Button htmlType="submit" type="primary">修改密码</Button>
                    <Button htmlType="reset">重置</Button>
                  </Space>
                </Form.Slot>
              </Form>
            </TabPane>

            <TabPane tab="账号绑定" itemKey="account">
              <div className="profile-qq-card">
                <span className="profile-qq-card__icon" aria-hidden="true">
                  QQ
                </span>
                <div className="profile-qq-card__main">
                  <div className="profile-qq-card__title">
                    <h3>QQ 账号</h3>
                    <Tag color={profile.qqBinding?.bound ? 'green' : 'grey'}>
                      {profile.qqBinding?.bound ? '已绑定' : '未绑定'}
                    </Tag>
                  </div>
                  <p>
                    绑定 QQ 后，可以直接使用 QQ 扫码或 QQ 授权登录当前账号；
                    原账号密码登录方式仍然保留。
                  </p>
                  {profile.qqBinding?.bound ? (
                    <div className="profile-qq-card__meta">
                      <Avatar
                        size="small"
                        src={profile.qqBinding.avatarUrl || undefined}
                        color="blue"
                      >
                        {(profile.qqBinding.nickname || 'Q').slice(0, 1).toUpperCase()}
                      </Avatar>
                      <div>
                        <strong>{profile.qqBinding.nickname || 'QQ 用户'}</strong>
                        {profile.qqBinding.boundAt ? (
                          <span>绑定时间：{profile.qqBinding.boundAt}</span>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
                <div className="profile-qq-card__actions">
                  {profile.qqBinding?.bound ? (
                    profile.qqBinding.canUnbind ? (
                      <Popconfirm
                        title="确认解绑 QQ？"
                        content="解绑后将无法使用该 QQ 登录当前账号，但账号密码登录不受影响。"
                        onConfirm={() => void handleUnbindQQ()}
                      >
                        <Button
                          theme="borderless"
                          type="danger"
                          loading={qqBindingBusy}
                        >
                          解绑 QQ
                        </Button>
                      </Popconfirm>
                    ) : (
                      <span className="profile-qq-card__locked">
                        该账号由 QQ 自动创建，不能解绑 QQ
                      </span>
                    )
                  ) : (
                    <Button
                      theme="solid"
                      type="primary"
                      loading={qqBindingBusy}
                      onClick={() => void handleBindQQ()}
                    >
                      绑定 QQ
                    </Button>
                  )}
                </div>
              </div>

              <div className="profile-qq-notice">
                <strong>绑定说明</strong>
                <p>
                  如果您的账号是通过用户名注册的，绑定 QQ 后就能直接使用 QQ 扫码登录；
                  同一个 QQ 只能绑定一个本软件账号。
                </p>
              </div>
            </TabPane>

            <TabPane tab="会员权益" itemKey="membership">
              <Spin spinning={membershipLoading}>
                <div className="membership-profile" style={{ marginBottom: 24 }}>
                  <span className="membership-profile__icon">
                    <Tag color={membership?.active ? 'green' : 'grey'} size="large">
                      {membership?.superadmin
                        ? 'ADMIN'
                        : membership?.active
                          ? 'VIP'
                          : 'FREE'}
                    </Tag>
                  </span>
                  <div className="membership-profile__main">
                    <div className="membership-profile__title">
                      <h3 style={{ margin: 0 }}>
                        {membership?.superadmin
                          ? '超级管理员'
                          : membership?.active
                            ? membership.planName || '会员'
                            : '普通用户'}
                      </h3>
                      <Tag color={membership?.active ? 'green' : 'grey'}>
                        {membership?.superadmin
                          ? '全部权限'
                          : membership?.active
                            ? '会员有效'
                            : '未开通会员'}
                      </Tag>
                    </div>
                    <p style={{ margin: 0, color: 'var(--semi-color-text-2)' }}>
                      {membership?.superadmin
                        ? '管理员自动拥有全部功能权限。'
                        : membership?.active
                          ? membership.permanent
                            ? '永久有效'
                            : `有效期至 ${membership.expiresAt || '-'}`
                          : '如需开通会员，请联系管理员。'}
                    </p>
                  </div>
                  <Button
                    loading={membershipLoading}
                    onClick={() => dispatch(refreshMembershipStatus() as any)}
                  >
                    刷新状态
                  </Button>
                </div>

                <Descriptions
                  data={[
                    {
                      key: '合同审计每月额度',
                      value:
                        membership?.monthlyQuota === -1
                          ? '不限次数'
                          : `已使用 ${membership?.monthlyUsed ?? 0} / ${
                              membership?.monthlyQuota ?? 0
                            } 次，剩余 ${membership?.remainingAudits ?? 0} 次`,
                    },
                    {
                      key: '合同审计记录保留',
                      value:
                        membership?.historyRetentionDays === -1
                          ? '长期保留'
                          : membership?.historyRetentionDays
                            ? `最近 ${membership.historyRetentionDays} 天`
                            : '不保留记录',
                    },
                  ]}
                />

                <div className="membership-benefit-section">
                  <div className="membership-benefit-section__head">
                    <div>
                      <h4>各功能权益一览</h4>
                      <p>
                        不同功能分别计算额度；开通会员后，下方权益同步解锁。当前身份：
                        {membershipActive
                          ? membership?.superadmin
                            ? '超级管理员'
                            : membership?.planName || '会员'
                          : '免费版'}
                        。
                      </p>
                    </div>
                    <Tag color={membershipActive ? 'green' : 'grey'}>
                      {membershipActive ? '会员权益生效中' : '当前为免费版'}
                    </Tag>
                  </div>

                  <div className="membership-module-grid">
                    {benefitGroups.map((group) => (
                      <article
                        key={group.id}
                        className={`membership-module-card ${
                          membershipActive ? 'is-member' : ''
                        }`}
                      >
                        <header>
                          <span className="membership-module-card__index">
                            {group.index}
                          </span>
                          <div>
                            <strong>{group.title}</strong>
                            <p>{group.description}</p>
                          </div>
                        </header>

                        <div className="membership-module-rows">
                          {group.rows.map((row) => (
                            <div
                              key={row.label}
                              className="membership-module-row"
                            >
                              <span>{row.label}</span>
                              <div className="membership-tier-pair">
                                <span
                                  className={
                                    membershipActive ? '' : 'is-current'
                                  }
                                >
                                  <small>免费版</small>
                                  {row.free}
                                </span>
                                <span
                                  className={
                                    membershipActive ? 'is-current' : ''
                                  }
                                >
                                  <small>会员</small>
                                  {row.member}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="membership-other-ai">
                    <strong>其他 AI 功能</strong>
                    <div className="membership-other-ai__grid">
                      {OTHER_AI_FEATURES.map((item) => {
                        const required = Boolean(
                          features?.[item.key]
                        );
                        return (
                          <div key={item.key}>
                            <span>{item.label}</span>
                            <Tag
                              size="small"
                              color={
                                !required
                                  ? 'blue'
                                  : membershipActive
                                    ? 'green'
                                    : 'orange'
                              }
                            >
                              {!required
                                ? '所有用户可用'
                                : membershipActive
                                  ? '已解锁'
                                  : '会员专享'}
                            </Tag>
                          </div>
                        );
                      })}
                    </div>
                    <p>
                      以上 AI 功能不占用合同审计、拍照策划、视频策划或小工具导出额度；后台开启会员权限后，仅会员和超级管理员可使用。
                    </p>
                  </div>
                </div>
              </Spin>
            </TabPane>
          </Tabs>
        </Card>
      </div>
    </div>
  );
};

export default UserProfile;
