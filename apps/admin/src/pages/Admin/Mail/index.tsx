import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Select,
  Spin,
  Tabs,
  Tag,
  TextArea,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconCheckList,
  IconMail,
  IconRefresh,
  IconSend,
  IconTickCircle,
} from '@douyinfe/semi-icons';
import {
  broadcastMail,
  fetchMailAudienceCounts,
  fetchMailSettings,
  saveMailSettings,
  sendMailTest,
} from '@/api/Mail';

const { Text, Title } = Typography;

const DEFAULT_SETTINGS: Api.MailAdmin.Settings = {
  enabled: false,
  configured: false,
  host: '',
  port: 587,
  security: 'starttls',
  username: '',
  passwordConfigured: false,
  passwordSource: 'none',
  from: '',
  fromName: '鱼梦工具',
  source: 'none',
  updatedAt: '',
  updatedBy: '',
};

const EMPTY_COUNTS: Api.MailAdmin.AudienceCounts = {
  all: 0,
  normal: 0,
  vip: 0,
};

const SECURITY_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'SSL/TLS（常用 465）', value: 'ssl' },
  { label: 'STARTTLS（常用 587）', value: 'starttls' },
  { label: '无加密（仅内网/测试）', value: 'none' },
];

const AUDIENCES = [
  { key: 'all', title: '全部正常用户', description: '所有启用账号且填写了邮箱的用户' },
  { key: 'normal', title: '普通用户', description: '未开通会员且非超级管理员的用户' },
  { key: 'vip', title: 'VIP 会员', description: '当前会员仍有效的用户' },
] as const;

const MailAdminPage: React.FC = () => {
  const [tab, setTab] = useState<'smtp' | 'broadcast'>('smtp');
  const [settings, setSettings] =
    useState<Api.MailAdmin.Settings>(DEFAULT_SETTINGS);
  const [password, setPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testResult, setTestResult] =
    useState<Api.MailAdmin.TestResult | null>(null);

  const [counts, setCounts] =
    useState<Api.MailAdmin.AudienceCounts>(EMPTY_COUNTS);
  const [countsLoading, setCountsLoading] = useState(false);
  const [audience, setAudience] =
    useState<'all' | 'normal' | 'vip'>('all');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [broadcastResult, setBroadcastResult] =
    useState<Api.MailAdmin.BroadcastResult | null>(null);

  const loadCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const response = await fetchMailAudienceCounts();
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setCounts(response.data);
    } finally {
      setCountsLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsResponse, countsResponse] = await Promise.all([
        fetchMailSettings(),
        fetchMailAudienceCounts(),
      ]);
      if (settingsResponse.error || !settingsResponse.data) {
        Toast.error(requestMessage(settingsResponse.error));
        return;
      }
      setSettings(settingsResponse.data);
      if (countsResponse.data) setCounts(countsResponse.data);
      setPassword('');
      setClearPassword(false);
      setTestResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = <K extends keyof Api.MailAdmin.Settings>(
    key: K,
    value: Api.MailAdmin.Settings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setTestResult(null);
  };

  const buildPayload = (): Api.MailAdmin.UpdateSettings => ({
    enabled: settings.enabled,
    host: settings.host.trim(),
    port: Number(settings.port) || 587,
    security: settings.security,
    username: settings.username.trim(),
    password: password.trim() || undefined,
    clearPassword,
    from: settings.from.trim(),
    fromName: settings.fromName.trim(),
  });

  const save = async (showToast = true) => {
    setSaving(true);
    try {
      const response = await saveMailSettings(buildPayload());
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return false;
      }
      setSettings(response.data);
      setPassword('');
      setClearPassword(false);
      if (showToast) Toast.success('SMTP 配置已保存');
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndTest = async () => {
    if (!testTo.trim()) {
      Toast.warning('请输入测试收件邮箱');
      return;
    }
    const saved = await save(false);
    if (!saved) return;
    setTesting(true);
    setTestResult(null);
    try {
      const response = await sendMailTest(testTo.trim());
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setTestResult(response.data);
      Toast.success('测试邮件发送成功，请检查收件箱');
    } finally {
      setTesting(false);
    }
  };

  const changeSecurity = (value: string) => {
    setSettings((current) => {
      let port = current.port;
      if (value === 'ssl' && port !== 465) port = 465;
      if (value === 'starttls' && port !== 587) port = 587;
      return { ...current, security: value, port };
    });
    setTestResult(null);
  };

  const openBroadcastConfirm = () => {
    if (!settings.configured) {
      Toast.warning('请先完成并启用 SMTP 配置');
      setTab('smtp');
      return;
    }
    if (!subject.trim()) {
      Toast.warning('请填写邮件标题');
      return;
    }
    if (!content.trim()) {
      Toast.warning('请填写通知正文');
      return;
    }
    if (counts[audience] === 0) {
      Toast.warning('当前收件范围内没有可用邮箱');
      return;
    }
    setConfirmVisible(true);
  };

  const submitBroadcast = async () => {
    setSending(true);
    try {
      const response = await broadcastMail({
        audience,
        subject: subject.trim(),
        content: content.trim(),
      });
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setBroadcastResult(response.data);
      setConfirmVisible(false);
      setSubject('');
      setContent('');
      Toast.success(
        response.data.failed
          ? `群发完成：成功 ${response.data.sent}，失败 ${response.data.failed}`
          : `群发完成：已发送 ${response.data.sent} 封`
      );
      void loadCounts();
    } finally {
      setSending(false);
    }
  };

  const audienceMeta = useMemo(
    () => AUDIENCES.find((item) => item.key === audience) || AUDIENCES[0],
    [audience]
  );

  return (
    <div className="ai-page mail-admin-page">
      <header className="ai-page-head">
        <div>
          <h1>邮件服务</h1>
          <Text className="ai-page-subtitle">
            在后台配置 SMTP 邮件服务、测试发信，并向本软件用户群发通知邮件。配置保存后立即生效，注册验证码也会自动使用这里的配置。
          </Text>
        </div>
        <Button icon={<IconRefresh />} loading={loading} onClick={() => void load()}>
          刷新
        </Button>
      </header>

      <Spin spinning={loading}>
        <Card bodyStyle={{ padding: 0 }}>
          <Tabs
            activeKey={tab}
            onChange={(key) => setTab(key as 'smtp' | 'broadcast')}
            tabList={[
              { tab: 'SMTP 配置', itemKey: 'smtp' },
              { tab: '群发通知', itemKey: 'broadcast' },
            ]}
            className="admin-ai-tabs"
          />

          {tab === 'smtp' ? (
            <div className="mail-admin-smtp">
              <section className="mail-admin-panel">
                <div className="mail-admin-panel__head">
                  <div>
                    <Title heading={5} style={{ margin: 0 }}>
                      SMTP 发信服务
                    </Title>
                    <Text type="tertiary" size="small">
                      支持 SSL/TLS、STARTTLS 与无加密内网服务器；密码只在服务端加密保存。
                    </Text>
                  </div>
                  <Tag
                    color={settings.configured ? 'green' : 'orange'}
                    prefixIcon={
                      settings.configured ? <IconTickCircle /> : <IconMail />
                    }
                  >
                    {settings.configured
                      ? 'SMTP 已就绪'
                      : settings.enabled
                        ? '配置不完整'
                        : 'SMTP 未启用'}
                  </Tag>
                </div>

                <div className="mail-admin-enable">
                  <Checkbox
                    checked={settings.enabled}
                    onChange={(event) =>
                      update('enabled', Boolean(event.target.checked))
                    }
                  >
                    启用邮件服务（注册验证码、找回密码、测试发信与群发通知）
                  </Checkbox>
                  <Text type="tertiary" size="small">
                    配置来源：
                    {settings.source === 'admin'
                      ? '后台数据库'
                      : settings.source === 'environment'
                        ? '服务端环境变量'
                        : '尚未配置'}
                    {settings.updatedAt
                      ? ` · ${settings.updatedBy || 'admin'} · ${settings.updatedAt}`
                      : ''}
                  </Text>
                </div>

                <div className="mail-admin-grid">
                  <Field label="SMTP 服务器">
                    <Input
                      value={settings.host}
                      onChange={(value) => update('host', value)}
                      placeholder="例如 smtp.qq.com"
                    />
                  </Field>
                  <Field label="端口">
                    <InputNumber
                      value={settings.port}
                      min={1}
                      max={65535}
                      onChange={(value) => update('port', Number(value) || 587)}
                      style={{ width: '100%' }}
                    />
                  </Field>
                  <Field label="加密方式">
                    <Select<string>
                      value={settings.security}
                      optionList={SECURITY_OPTIONS}
                      onChange={(value) => changeSecurity(String(value ?? 'starttls'))}
                      style={{ width: '100%' }}
                    />
                  </Field>
                  <Field label="发件邮箱">
                    <Input
                      value={settings.from}
                      onChange={(value) => update('from', value)}
                      placeholder="例如 noreply@example.com"
                    />
                  </Field>
                  <Field label="发件人名称">
                    <Input
                      value={settings.fromName}
                      onChange={(value) => update('fromName', value)}
                      placeholder="鱼梦工具"
                    />
                  </Field>
                  <Field label="SMTP 用户名">
                    <Input
                      value={settings.username}
                      onChange={(value) => update('username', value)}
                      placeholder="通常与发件邮箱相同；无认证服务器留空"
                    />
                  </Field>
                </div>

                <div className="mail-admin-password-box">
                  <Field label="SMTP 密码 / 授权码">
                    <Input
                      mode="password"
                      value={password}
                      onChange={setPassword}
                      disabled={clearPassword}
                      placeholder={
                        settings.passwordConfigured
                          ? '已加密保存；留空表示不修改'
                          : '输入邮箱 SMTP 密码或授权码'
                      }
                    />
                  </Field>
                  <div className="mail-admin-password-meta">
                    <Checkbox
                      checked={clearPassword}
                      onChange={(event) => {
                        setClearPassword(Boolean(event.target.checked));
                        if (event.target.checked) setPassword('');
                      }}
                    >
                      清除后台保存的 SMTP 密码
                    </Checkbox>
                    <Text type="tertiary" size="small">
                      密码来源：
                      {settings.passwordSource === 'admin'
                        ? '后台加密保存'
                        : settings.passwordSource === 'environment'
                          ? '服务端环境变量'
                          : '未配置'}
                    </Text>
                  </div>
                </div>

                <div className="mail-admin-test-box">
                  <Field label="测试收件邮箱">
                    <Input
                      value={testTo}
                      onChange={(value) => setTestTo(value)}
                      placeholder="输入你的邮箱，保存配置后发送测试邮件"
                    />
                  </Field>
                  <div className="mail-admin-actions">
                    <Button onClick={() => void save()}>保存配置</Button>
                    <Button
                      type="primary"
                      icon={<IconSend />}
                      loading={saving || testing}
                      onClick={() => void handleSaveAndTest()}
                    >
                      保存并发送测试邮件
                    </Button>
                    {testResult ? (
                      <Tag color="green" prefixIcon={<IconTickCircle />}>
                        已发送至 {testResult.to} · {testResult.latencyMs}ms
                      </Tag>
                    ) : null}
                  </div>
                </div>
              </section>

              <aside className="mail-admin-note">
                <IconMail size="extra-large" />
                <Title heading={6}>常见配置</Title>
                <Text>QQ / 企业邮箱常用 465 + SSL/TLS，或 587 + STARTTLS。</Text>
                <Text>密码通常需要填写邮箱后台生成的“SMTP 授权码”，不是网页登录密码。</Text>
                <Title heading={6}>安全说明</Title>
                <Text>
                  SMTP 密码使用 AES-256-GCM 加密保存，后台接口只返回“是否已配置”，不会返回密码明文。
                </Text>
              </aside>
            </div>
          ) : (
            <div className="mail-admin-broadcast">
              <section className="mail-admin-panel">
                <div className="mail-admin-panel__head">
                  <div>
                    <Title heading={5} style={{ margin: 0 }}>
                      群发通知邮件
                    </Title>
                    <Text type="tertiary" size="small">
                      仅向启用账号且填写了有效邮箱的软件用户发送；同一邮箱不会重复投递。
                    </Text>
                  </div>
                  <Tag color={settings.configured ? 'green' : 'orange'}>
                    {settings.configured ? '发信服务可用' : '请先配置 SMTP'}
                  </Tag>
                </div>

                <div className="mail-admin-section-title">
                  <Text strong>选择收件范围</Text>
                  <Text type="tertiary" size="small">
                    当前用户与会员状态实时统计
                  </Text>
                </div>
                <div className="mail-audience-grid">
                  {AUDIENCES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`mail-audience-card ${
                        audience === item.key ? 'is-active' : ''
                      }`}
                      onClick={() => setAudience(item.key)}
                    >
                      <span>{item.title}</span>
                      <strong>
                        {countsLoading
                          ? '…'
                          : Number(counts[item.key] || 0).toLocaleString()}
                      </strong>
                      <small>{item.description}</small>
                    </button>
                  ))}
                </div>

                <div className="mail-compose-grid">
                  <Field label="邮件标题">
                    <Input
                      value={subject}
                      onChange={setSubject}
                      maxLength={120}
                      showClear
                      placeholder="例如：鱼梦工具功能更新通知"
                    />
                  </Field>
                  <Field label="通知正文">
                    <TextArea
                      value={content}
                      onChange={setContent}
                      maxLength={5000}
                      autosize={{ minRows: 11, maxRows: 24 }}
                      placeholder={'支持换行，例如：\n\n大家好，\n\n鱼梦工具已完成新一轮升级……\n\n感谢使用！'}
                    />
                  </Field>
                </div>

                <div className="mail-admin-broadcast__foot">
                  <Text type="tertiary" size="small">
                    将发送给「{audienceMeta.title}」共 {counts[audience]} 位用户，发送后不可撤回。
                  </Text>
                  <Button
                    type="primary"
                    icon={<IconSend />}
                    disabled={!settings.configured || counts[audience] === 0}
                    onClick={openBroadcastConfirm}
                  >
                    预览并发送群发
                  </Button>
                </div>
              </section>

              {broadcastResult ? (
                <section className="mail-admin-result">
                  <div className="mail-admin-result__head">
                    <div>
                      <Title heading={5} style={{ margin: 0 }}>
                        最近一次群发结果
                      </Title>
                      <Text type="tertiary" size="small">
                        {AUDIENCES.find((item) => item.key === broadcastResult.audience)?.title ||
                          broadcastResult.audience}
                      </Text>
                    </div>
                    <Tag
                      color={broadcastResult.failed ? 'orange' : 'green'}
                      prefixIcon={<IconCheckList />}
                    >
                      成功 {broadcastResult.sent} / 失败 {broadcastResult.failed}
                    </Tag>
                  </div>
                  <div className="mail-admin-result__stats">
                    <div><span>收件人</span><strong>{broadcastResult.total}</strong></div>
                    <div><span>发送成功</span><strong>{broadcastResult.sent}</strong></div>
                    <div><span>发送失败</span><strong>{broadcastResult.failed}</strong></div>
                  </div>
                  {broadcastResult.failures.length > 0 ? (
                    <div className="mail-admin-failures">
                      <Text strong>失败明细（最多显示 30 条）</Text>
                      {broadcastResult.failures.map((item) => (
                        <div key={`${item.userId}-${item.email}`}>
                          <b>{item.username}</b>
                          <span>{item.email}</span>
                          <small>{item.error}</small>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}
            </div>
          )}
        </Card>
      </Spin>

      <Modal
        title="确认群发通知邮件"
        visible={confirmVisible}
        confirmLoading={sending}
        onOk={() => void submitBroadcast()}
        onCancel={() => setConfirmVisible(false)}
        okText="确认发送"
        cancelText="再检查一下"
      >
        <div className="mail-confirm-preview">
          <div><span>收件范围</span><strong>{audienceMeta.title}</strong></div>
          <div><span>预计收件人</span><strong>{counts[audience]} 位</strong></div>
          <div><span>邮件标题</span><strong>{subject.trim()}</strong></div>
          <div className="is-content">
            <span>通知正文</span>
            <p>{content.trim()}</p>
          </div>
        </div>
        <Text type="warning" size="small">
          邮件发送后无法撤回，请再次确认收件范围和正文内容。
        </Text>
      </Modal>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="admin-ai-field">
    <Text strong size="small">
      {label}
    </Text>
    {children}
  </div>
);

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

export default MailAdminPage;
