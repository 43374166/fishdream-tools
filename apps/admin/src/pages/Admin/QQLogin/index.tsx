import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Spin,
  Tag,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconKey,
  IconRefresh,
  IconTickCircle,
  IconUser,
} from '@douyinfe/semi-icons';
import {
  fetchQQLoginSettings,
  saveQQLoginSettings,
} from '@/api/QQLogin';

const { Text, Title } = Typography;

const DEFAULT_SETTINGS: Api.QQLogin.Settings = {
  enabled: false,
  configured: false,
  ready: false,
  appId: '',
  appKeyConfigured: false,
  redirectUri: '',
  frontendBaseUrl: '',
  scope: 'get_user_info',
  updatedAt: '',
  updatedBy: '',
};

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

function callbackDomain(redirectUri: string) {
  try {
    const parsed = new URL(redirectUri);
    return parsed.host || '';
  } catch {
    return '';
  }
}

const QQLoginAdminPage: React.FC = () => {
  const [settings, setSettings] =
    useState<Api.QQLogin.Settings>(DEFAULT_SETTINGS);
  const [appKey, setAppKey] = useState('');
  const [clearAppKey, setClearAppKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchQQLoginSettings();
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
      setAppKey('');
      setClearAppKey(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = <K extends keyof Api.QQLogin.Settings>(
    key: K,
    value: Api.QQLogin.Settings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await saveQQLoginSettings({
        enabled: settings.enabled,
        appId: settings.appId.trim(),
        appKey: appKey.trim() || undefined,
        clearAppKey,
        redirectUri: settings.redirectUri.trim(),
        frontendBaseUrl: settings.frontendBaseUrl.trim(),
        scope: settings.scope.trim() || 'get_user_info',
      });
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
      setAppKey('');
      setClearAppKey(false);
      Toast.success('QQ 登录配置已保存');
    } finally {
      setSaving(false);
    }
  };

  const domain = callbackDomain(settings.redirectUri);

  return (
    <div className="ai-page qq-login-admin-page">
      <header className="ai-page-head">
        <div>
          <h1>QQ 登录</h1>
          <Text className="ai-page-subtitle">
            在后台配置 QQ 互联 OAuth 登录。AppKey 加密保存，保存后立即生效，无需修改代码或重启服务。
          </Text>
        </div>
        <Button icon={<IconRefresh />} loading={loading} onClick={() => void load()}>
          刷新
        </Button>
      </header>

      <Spin spinning={loading}>
        <div className="qq-login-admin-layout">
          <Card>
            <div className="qq-login-admin-panel">
              <div className="qq-login-admin-head">
                <div>
                  <Title heading={5} style={{ margin: 0 }}>
                    QQ 互联配置
                  </Title>
                  <Text type="tertiary" size="small">
                    使用 QQ 互联网站应用（OAuth 2.0）授权；PC 端支持站内扫码，手机端自动跳转 QQ 授权页。
                  </Text>
                </div>
                <Tag
                  color={settings.ready ? 'green' : settings.enabled ? 'orange' : 'grey'}
                  prefixIcon={settings.ready ? <IconTickCircle /> : <IconUser />}
                >
                  {settings.ready
                    ? 'QQ 登录已启用'
                    : settings.enabled
                      ? '配置不完整'
                      : 'QQ 登录未启用'}
                </Tag>
              </div>

              <div className="qq-login-admin-enable">
                <Checkbox
                  checked={settings.enabled}
                  onChange={(event) =>
                    update('enabled', Boolean(event.target.checked))
                  }
                >
                  启用 QQ 登录（启用后用户端 QQ 登录按钮可发起授权）
                </Checkbox>
                <Text type="tertiary" size="small">
                  {settings.updatedAt
                    ? `上次更新：${settings.updatedBy || 'admin'} · ${settings.updatedAt}`
                    : '尚未保存过配置'}
                </Text>
              </div>

              <div className="qq-login-admin-grid">
                <label className="qq-login-admin-field">
                  <span>QQ AppID</span>
                  <Input
                    value={settings.appId}
                    onChange={(value) => update('appId', value)}
                    placeholder="填写 QQ 互联应用的 AppID"
                    maxLength={128}
                  />
                </label>
                <label className="qq-login-admin-field">
                  <span>授权 Scope</span>
                  <Input
                    value={settings.scope}
                    onChange={(value) => update('scope', value)}
                    placeholder="get_user_info"
                    maxLength={128}
                  />
                </label>
                <label className="qq-login-admin-field qq-login-admin-field--full">
                  <span>QQ 回调地址（Redirect URI）</span>
                  <Input
                    value={settings.redirectUri}
                    onChange={(value) => update('redirectUri', value)}
                    placeholder="https://你的域名/prod-api/auth/qq/callback"
                    maxLength={512}
                  />
                  <small>
                    必须与 QQ 互联后台配置的地址完全一致，路径需以
                    <code>/auth/qq/callback</code> 结尾。
                  </small>
                </label>
                <label className="qq-login-admin-field qq-login-admin-field--full">
                  <span>前端登录页地址（可选）</span>
                  <Input
                    value={settings.frontendBaseUrl}
                    onChange={(value) => update('frontendBaseUrl', value)}
                    placeholder="留空时自动使用回调地址的域名"
                    maxLength={512}
                  />
                  <small>
                    QQ 登录成功后跳转的前端站点地址；留空会从回调地址自动推导。
                  </small>
                </label>
              </div>

              <div className="qq-login-admin-key-box">
                <label className="qq-login-admin-field">
                  <span>QQ AppKey</span>
                  <Input
                    mode="password"
                    value={appKey}
                    onChange={setAppKey}
                    disabled={clearAppKey}
                    placeholder={
                      settings.appKeyConfigured
                        ? '已加密保存；留空表示不修改'
                        : '填写 QQ 互联应用的 AppKey'
                    }
                    maxLength={256}
                  />
                </label>
                <div className="qq-login-admin-key-meta">
                  <Checkbox
                    checked={clearAppKey}
                    onChange={(event) => {
                      const checked = Boolean(event.target.checked);
                      setClearAppKey(checked);
                      if (checked) setAppKey('');
                    }}
                  >
                    清除后台保存的 AppKey
                  </Checkbox>
                  <Text type="tertiary" size="small">
                    AppKey 使用 AES-256-GCM 加密保存，接口不会返回明文。
                  </Text>
                </div>
              </div>

              <div className="qq-login-admin-actions">
                <Button type="primary" loading={saving} onClick={() => void save()}>
                  保存 QQ 登录配置
                </Button>
              </div>
            </div>
          </Card>

          <aside className="qq-login-admin-note">
            <IconKey size="extra-large" />
            <Title heading={6}>QQ 互联后台怎么填</Title>
            <Text>
              1. 在 QQ 互联创建或打开网站应用，填写 AppID 和 AppKey。
            </Text>
            <Text>
              2. “网站回调域”填写回调地址的域名部分，不含协议和路径；非标准端口按 QQ 后台要求填写域名或域名加端口。
            </Text>
            <Text>
              3. 将完整回调地址填入左侧“QQ 回调地址”，并确保 QQ 后台允许该地址回调。
            </Text>
            {domain ? (
              <div className="qq-login-admin-domain">
                <span>当前回调域</span>
                <strong>{domain}</strong>
              </div>
            ) : (
              <div className="qq-login-admin-domain is-empty">
                <span>当前回调域</span>
                <strong>填写回调地址后自动显示</strong>
              </div>
            )}
            <Text type="tertiary" size="small">
              如果 QQ 后台提示回调域不匹配，请检查协议、端口和回调路径是否与左侧配置完全一致。
            </Text>
          </aside>
        </div>
      </Spin>
    </div>
  );
};

export default QQLoginAdminPage;
