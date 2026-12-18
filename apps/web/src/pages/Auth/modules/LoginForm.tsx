import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Divider,
  Input,
  Modal,
  Spin,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconHome,
  IconLock,
  IconMail,
  IconPhone,
  IconRefresh,
  IconSafe,
  IconShield,
  IconUser,
  IconMoon,
  IconSun,
} from '@douyinfe/semi-icons';
import QRCode from 'qrcode';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  createQRLogin,
  createQQQRLogin,
  fetchQQLoginAvailability,
  fetchQRLoginStatus,
  fetchQQQRLoginStatus,
  registerAccount,
  resetPassword,
  sendPasswordResetCode,
  sendRegisterCode,
  startQQLogin,
} from '@/api/Auth';
import { fetchMembershipPublicInfo } from '@/api/Membership';
import { login, setSessionTokens } from '@/store/authSlice';
import type { AppDispatch, RootState } from '@/store/store';
import {
  applyThemeModeWithTransition,
  getNextThemeMode,
} from '@/utils/theme';
import LegalDocumentContent, {
  LEGAL_DOCUMENTS,
  type LegalDocType,
} from '@/components/LegalDocument';

const { Text } = Typography;
const APP_TITLE = import.meta.env.VITE_APP_TITLE || '鱼梦工具';

type AuthMode = 'login' | 'register' | 'forgot' | 'qr';
type QQModalStatus =
  | 'loading'
  | 'pending'
  | 'confirmed'
  | 'expired'
  | 'cancelled'
  | 'failed';

const QQ_ERROR_MESSAGES: Record<string, string> = {
  cancelled: '已取消 QQ 登录',
  config: 'QQ 登录尚未配置或未启用，请联系管理员',
  state: 'QQ 登录请求已失效，请重新发起',
  invalid: 'QQ 授权参数不完整，请重新登录',
  disabled: '该 QQ 绑定的账号已停用，请联系管理员',
  qq: 'QQ 授权失败，请稍后重试',
  server: 'QQ 登录失败，请稍后重试',
};

const QQ_QR_ERROR_MESSAGES: Record<string, string> = {
  cancelled: '已取消 QQ 授权，请刷新二维码重试',
  expired: '二维码已过期，请刷新后重试',
  state: '二维码已过期，请刷新后重试',
  disabled: '该 QQ 绑定的账号已停用，请联系管理员',
  config: 'QQ 登录尚未配置或未启用，请联系管理员',
  qq: 'QQ 授权失败，请刷新二维码重试',
  server: 'QQ 登录失败，请刷新二维码重试',
};

const LoginForm: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const location = useLocation();
  const themeMode = useSelector((state: RootState) => state.theme.mode);
  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [account, setAccount] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [registerVipDays, setRegisterVipDays] = useState(0);
  const [qqLoginEnabled, setQqLoginEnabled] = useState(false);
  const [qqRedirecting, setQqRedirecting] = useState(false);
  const [qqQRVisible, setQqQRVisible] = useState(false);
  const [qqQRLoading, setQqQRLoading] = useState(false);
  const [qqQRImage, setQqQRImage] = useState('');
  const [qqQRStatus, setQqQRStatus] = useState<QQModalStatus>('loading');
  const [qqQRError, setQqQRError] = useState('');
  const qqQRTimerRef = useRef<number | null>(null);
  const qqQRGenerationRef = useRef(0);
  const [codeCooldown, setCodeCooldown] = useState(0);
  const countdownRef = useRef(0);

  const [qrImage, setQrImage] = useState('');
  const [qrStatus, setQrStatus] = useState<Api.Auth.QRStatusData['status']>('pending');
  const qrTimerRef = useRef<number | null>(null);
  const qrGenerationRef = useRef(0);

  const from = (location.state as { from?: string } | null)?.from || '/';
  const themeIcon =
    themeMode === 'dark' ? (
      <IconMoon />
    ) : (
      <IconSun />
    );

  useEffect(
    () => () => {
      window.clearInterval(countdownRef.current);
      if (qrTimerRef.current) window.clearInterval(qrTimerRef.current);
      if (qqQRTimerRef.current) window.clearInterval(qqQRTimerRef.current);
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetchMembershipPublicInfo()
      .then((response) => {
        if (active && response.data) {
          setRegisterVipDays(Number(response.data.registerVipDays) || 0);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchQQLoginAvailability()
      .then((response) => {
        if (active && response.data) {
          setQqLoginEnabled(Boolean(response.data.enabled));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const errorCode = new URLSearchParams(location.search).get('qq_error');
    if (!errorCode) return;
    Toast.error(QQ_ERROR_MESSAGES[errorCode] || 'QQ 登录失败，请稍后重试');
  }, [location.search]);

  useEffect(() => {
    if (mode !== 'qr') {
      if (qrTimerRef.current) {
        window.clearInterval(qrTimerRef.current);
        qrTimerRef.current = null;
      }
      return;
    }
    void prepareQR();
    return () => {
      if (qrTimerRef.current) {
        window.clearInterval(qrTimerRef.current);
        qrTimerRef.current = null;
      }
    };
    // prepareQR is defined once for the current render; mode is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const startCountdown = () => {
    setCodeCooldown(60);
    window.clearInterval(countdownRef.current);
    countdownRef.current = window.setInterval(() => {
      setCodeCooldown((value) => {
        if (value <= 1) {
          window.clearInterval(countdownRef.current);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
  };

  const switchAuthMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage('');
    setCode('');
  };

  const completeLogin = (
    tokens: Api.Auth.LoginToken,
    destination: string = from
  ) => {
    const accessToken = tokens.token || tokens.accessToken;
    if (!accessToken) throw new Error('登录响应缺少 token');
    dispatch(
      setSessionTokens({
        token: accessToken,
        refreshToken: tokens.refreshToken,
      })
    );
    navigate(destination, { replace: true });
  };

  const clearQQQRTimer = () => {
    if (qqQRTimerRef.current) {
      window.clearInterval(qqQRTimerRef.current);
      qqQRTimerRef.current = null;
    }
  };

  const redirectToQQAuthorize = async () => {
    if (qqRedirecting) return;
    if (!qqLoginEnabled) {
      Toast.info('QQ 登录暂未开启，请联系管理员配置');
      return;
    }
    qqQRGenerationRef.current += 1;
    clearQQQRTimer();
    setQqQRVisible(false);
    setQqRedirecting(true);
    try {
      const response = await startQQLogin(from);
      if (response.error || !response.data?.authorizeUrl) {
        throw response.error || new Error('获取 QQ 授权地址失败');
      }
      window.location.assign(response.data.authorizeUrl);
    } catch (error) {
      setQqRedirecting(false);
      Toast.error(requestMessage(error));
    }
  };

  const prepareQQQR = async () => {
    const generation = qqQRGenerationRef.current + 1;
    qqQRGenerationRef.current = generation;
    clearQQQRTimer();
    setQqQRLoading(true);
    setQqQRImage('');
    setQqQRError('');
    setQqQRStatus('loading');
    try {
      const response = await createQQQRLogin(from);
      if (generation !== qqQRGenerationRef.current) return;
      if (response.error || !response.data?.authorizeUrl) {
        throw response.error || new Error('获取 QQ 扫码登录地址失败');
      }
      const session = response.data;
      const image = await QRCode.toDataURL(session.authorizeUrl, {
        width: 360,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#1d2129', light: '#ffffff' },
      });
      if (generation !== qqQRGenerationRef.current) return;
      setQqQRImage(image);
      setQqQRStatus('pending');
      setQqQRLoading(false);

      let inFlight = false;
      qqQRTimerRef.current = window.setInterval(async () => {
        if (inFlight) return;
        inFlight = true;
        try {
          const statusResponse = await fetchQQQRLoginStatus(
            session.sessionId,
            session.pollSecret
          );
          if (generation !== qqQRGenerationRef.current) return;
          if (statusResponse.error || !statusResponse.data) {
            const backendCode = Number(statusResponse.response?.data?.code);
            if (backendCode === 400 || backendCode === 503) {
              clearQQQRTimer();
              setQqQRStatus('failed');
              setQqQRError(requestMessage(statusResponse.error));
            }
            return;
          }
          const data = statusResponse.data;
          if (data.status === 'pending') return;

          clearQQQRTimer();
          if (data.status === 'confirmed' && data.token) {
            setQqQRStatus('confirmed');
            setQqQRVisible(false);
            Toast.success('QQ 登录成功');
            completeLogin(data.token, data.redirectPath || from);
            return;
          }
          if (data.status === 'expired' || data.status === 'cancelled' || data.status === 'failed') {
            setQqQRStatus(data.status);
            setQqQRError(
              data.message ||
                QQ_QR_ERROR_MESSAGES[data.errorCode || data.status] ||
                'QQ 登录失败，请刷新二维码重试'
            );
            return;
          }
          setQqQRStatus('failed');
          setQqQRError(
            data.status === 'consumed'
              ? '该二维码已使用，请刷新后重试'
              : 'QQ 登录失败，请刷新二维码重试'
          );
        } finally {
          inFlight = false;
        }
      }, 2000);
    } catch (error) {
      if (generation !== qqQRGenerationRef.current) return;
      setQqQRLoading(false);
      setQqQRStatus('failed');
      setQqQRError(toErrorMessage(error));
    }
  };

  const closeQQQRModal = () => {
    qqQRGenerationRef.current += 1;
    clearQQQRTimer();
    setQqQRVisible(false);
  };

  const handleQQLogin = () => {
    if (qqRedirecting) return;
    if (!qqLoginEnabled) {
      Toast.info('QQ 登录暂未开启，请联系管理员配置');
      return;
    }
    const isMobile = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(
      navigator.userAgent || ''
    );
    if (isMobile) {
      void redirectToQQAuthorize();
      return;
    }
    if (mode === 'qr') switchAuthMode('login');
    setQqQRVisible(true);
    void prepareQQQR();
  };

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      setErrorMessage('请输入账号和密码');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const data = await dispatch(login({ username, password })).unwrap();
      if (data) navigate(from, { replace: true });
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!username.trim() || !password || !email.trim()) {
      setErrorMessage('请完整填写用户名、邮箱和密码');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('密码至少需要 8 位');
      return;
    }
    if (!agreedToTerms) {
      setErrorMessage('请先阅读并同意《用户协议》和《隐私政策》');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await registerAccount({
        username: username.trim(),
        password,
        email: email.trim(),
        phone: phone.trim() || undefined,
        emailCode: code.trim(),
      });
      if (response.error || !response.data) throw new Error(requestMessage(response.error));
      const giftDays =
        Number(response.data.giftVipDays) || registerVipDays;
      completeLogin(response.data);
      Toast.success(
        giftDays > 0
          ? `注册成功，已赠送 ${giftDays} 天 VIP`
          : '注册成功'
      );
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!account.trim() || !code.trim() || !newPassword) {
      setErrorMessage('请填写账户、验证码和新密码');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await resetPassword({
        account: account.trim(),
        emailCode: code.trim(),
        newPassword,
      });
      if (response.error) throw new Error(requestMessage(response.error));
      Toast.success('密码已重置，请重新登录');
      setMode('login');
      setUsername(account);
      setPassword('');
      setCode('');
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async (purpose: 'register' | 'forgot') => {
    if (codeCooldown > 0) return;
    setErrorMessage('');
    try {
      const response =
        purpose === 'register'
          ? await sendRegisterCode(email.trim())
          : await sendPasswordResetCode(account.trim());
      if (response.error) throw new Error(requestMessage(response.error));
      Toast.success('验证码已发送');
      startCountdown();
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    }
  };

  const prepareQR = async () => {
    const generation = qrGenerationRef.current + 1;
    qrGenerationRef.current = generation;
    if (qrTimerRef.current) window.clearInterval(qrTimerRef.current);
    setQrImage('');
    setQrStatus('pending');
    setErrorMessage('');
    try {
      const response = await createQRLogin();
      if (response.error || !response.data) throw new Error(requestMessage(response.error));
      if (generation !== qrGenerationRef.current) return;
      const session = response.data;
      setQrImage(
        await QRCode.toDataURL(session.deepLink, {
          width: 280,
          margin: 2,
          color: { dark: '#1d2129', light: '#ffffff' },
        })
      );
      qrTimerRef.current = window.setInterval(async () => {
        const statusResponse = await fetchQRLoginStatus(
          session.sessionId,
          session.pollSecret
        );
        if (statusResponse.error || !statusResponse.data) return;
        const nextStatus = statusResponse.data.status;
        setQrStatus(nextStatus);
        if (nextStatus === 'confirmed' && statusResponse.data.token) {
          if (qrTimerRef.current) window.clearInterval(qrTimerRef.current);
          completeLogin(statusResponse.data.token);
        }
        if (nextStatus === 'expired' || nextStatus === 'cancelled') {
          if (qrTimerRef.current) window.clearInterval(qrTimerRef.current);
        }
      }, 2000);
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    }
  };

  const qrHint = useMemo(() => {
    switch (qrStatus) {
      case 'scanned':
        return '已扫码，请在手机端确认登录';
      case 'confirmed':
        return '登录已确认，正在进入鱼梦工具';
      case 'expired':
        return '二维码已过期，请刷新';
      case 'cancelled':
        return '本次扫码登录已取消';
      default:
        return '打开移动端 App 扫描二维码';
    }
  }, [qrStatus]);

  const qqQRHint = useMemo(() => {
    switch (qqQRStatus) {
      case 'loading':
        return '正在生成 QQ 登录二维码…';
      case 'confirmed':
        return '授权成功，正在进入鱼梦工具';
      case 'expired':
      case 'cancelled':
      case 'failed':
        return qqQRError || '二维码暂不可用，请刷新后重试';
      default:
        return '打开手机 QQ，扫描二维码并确认授权';
    }
  }, [qqQRError, qqQRStatus]);

  const qqQRInactive =
    qqQRStatus === 'expired' ||
    qqQRStatus === 'cancelled' ||
    qqQRStatus === 'failed';

  return (
    <section className="lm-panel">
      <div className="lm-panel__actions">
        <Button
          theme="borderless"
          type="tertiary"
          icon={themeIcon}
          aria-label="切换主题"
          onClick={(event) =>
            applyThemeModeWithTransition(getNextThemeMode(themeMode), dispatch, {
              x: event.clientX,
              y: event.clientY,
            })
          }
        />
        <Button
          theme="borderless"
          type="tertiary"
          icon={<IconHome />}
          aria-label="返回官网"
          onClick={() => window.open('https://home.fishdream.xyz:10443', '_blank', 'noopener,noreferrer')}
        />
      </div>

      <div className="lm-card">
        <header className="lm-card__head">
          <h2 className="lm-card__title">欢迎使用 {APP_TITLE}</h2>
          <p className="lm-card__desc">登录后开启更多精彩功能</p>
        </header>

        <div className="lm-auth-tabs" role="tablist" aria-label="登录方式">
          <button
            type="button"
            role="tab"
            aria-selected={mode !== 'qr'}
            className={`lm-auth-tab ${mode !== 'qr' ? 'is-active' : ''}`}
            onClick={() => {
              if (mode === 'qr') switchAuthMode('login');
            }}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'qr'}
            className={`lm-auth-tab ${mode === 'qr' ? 'is-active' : ''}`}
            onClick={() => switchAuthMode('qr')}
          >
            <QrTabIcon />
            扫码登录
          </button>
        </div>

        {errorMessage ? (
          <div className="lm-alert" role="alert">
            <IconShield />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {mode === 'login' ? (
          <div className="lm-auth-form">
            <Input
              size="large"
              prefix={<IconUser />}
              placeholder="账号 / 邮箱 / 手机号"
              value={username}
              onChange={setUsername}
              autoComplete="username"
            />
            <Input
              size="large"
              mode="password"
              prefix={<IconLock />}
              placeholder="密码"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              onEnterPress={handleLogin}
            />
            <Button
              className="lm-submit"
              theme="solid"
              type="primary"
              size="large"
              block
              loading={loading}
              onClick={handleLogin}
            >
              登录
            </Button>
          </div>
        ) : null}

        {mode === 'register' ? (
          <div className="lm-auth-form">
            {registerVipDays > 0 ? (
              <div className="lm-register-vip">
                <span className="lm-register-vip__badge">VIP</span>
                <div>
                  <strong>新用户注册即送 {registerVipDays} 天 VIP</strong>
                  <span>注册成功后自动开通，无需额外操作</span>
                </div>
              </div>
            ) : null}
            <Input
              size="large"
              prefix={<IconUser />}
              placeholder="用户名（3-50 位）"
              value={username}
              onChange={setUsername}
            />
            <Input
              size="large"
              prefix={<IconMail />}
              placeholder="邮箱"
              value={email}
              onChange={setEmail}
            />
            <Input
              size="large"
              prefix={<IconPhone />}
              placeholder="手机号（可选，用于后续绑定）"
              value={phone}
              onChange={setPhone}
            />
            <div className="lm-code-row">
              <Input
                size="large"
                prefix={<IconSafe />}
                placeholder="邮箱验证码"
                value={code}
                onChange={setCode}
              />
              <Button
                size="large"
                disabled={codeCooldown > 0 || !email.trim()}
                onClick={() => sendCode('register')}
              >
                {codeCooldown > 0 ? `${codeCooldown}s` : '发送验证码'}
              </Button>
            </div>
            <Input
              size="large"
              mode="password"
              prefix={<IconLock />}
              placeholder="密码（至少 8 位）"
              value={password}
              onChange={setPassword}
            />
            <div className="lm-register-consent">
              <Checkbox
                checked={agreedToTerms}
                onChange={(event) =>
                  setAgreedToTerms(Boolean(event.target.checked))
                }
                aria-label="同意用户协议和隐私政策"
              />
              <span>
                我已阅读并同意
                <button
                  type="button"
                  className="lm-inline-link"
                  onClick={() => setLegalDoc('terms')}
                >
                  《用户协议》
                </button>
                和
                <button
                  type="button"
                  className="lm-inline-link"
                  onClick={() => setLegalDoc('privacy')}
                >
                  《隐私政策》
                </button>
              </span>
            </div>
            <Button
              className="lm-submit"
              theme="solid"
              type="primary"
              size="large"
              block
              loading={loading}
              onClick={handleRegister}
            >
              注册并登录
            </Button>
            <Text type="tertiary" size="small">
              注册需要 SMTP 邮件服务已由服务端配置。
            </Text>
          </div>
        ) : null}

        {mode === 'forgot' ? (
          <div className="lm-auth-form">
            <Input
              size="large"
              prefix={<IconUser />}
              placeholder="用户名或邮箱"
              value={account}
              onChange={setAccount}
            />
            <div className="lm-code-row">
              <Input
                size="large"
                prefix={<IconSafe />}
                placeholder="邮箱验证码"
                value={code}
                onChange={setCode}
              />
              <Button
                size="large"
                disabled={codeCooldown > 0 || !account.trim()}
                onClick={() => sendCode('forgot')}
              >
                {codeCooldown > 0 ? `${codeCooldown}s` : '发送验证码'}
              </Button>
            </div>
            <Input
              size="large"
              mode="password"
              prefix={<IconLock />}
              placeholder="新密码"
              value={newPassword}
              onChange={setNewPassword}
            />
            <Button
              className="lm-submit"
              theme="solid"
              type="primary"
              size="large"
              block
              loading={loading}
              onClick={handleReset}
            >
              重置密码
            </Button>
          </div>
        ) : null}

        {mode === 'qr' ? (
          <div className="lm-qr-panel">
            {qrImage ? (
              <img src={qrImage} alt="扫码登录二维码" />
            ) : (
              <div className="lm-qr-placeholder">正在生成二维码…</div>
            )}
            <Text strong>{qrHint}</Text>
            <Text type="tertiary" size="small">
              二维码有效期约 2 分钟，确认后仅可使用一次。
            </Text>
            <Button icon={<IconRefresh />} onClick={prepareQR}>
              刷新二维码
            </Button>
            {qqLoginEnabled ? (
              <Button
                theme="borderless"
                type="tertiary"
                size="small"
                onClick={() => void handleQQLogin()}
              >
                使用手机 QQ 扫码登录
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="lm-auth-switch">
          {mode === 'login' || mode === 'qr' ? (
            <>
              <button
                type="button"
                className="lm-auth-switch__link"
                onClick={() => switchAuthMode('register')}
              >
                立即注册
              </button>
              <span className="lm-auth-switch__sep" aria-hidden="true" />
              <button
                type="button"
                className="lm-auth-switch__link"
                onClick={() => switchAuthMode('forgot')}
              >
                忘记密码
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="lm-auth-switch__link"
                onClick={() => switchAuthMode('login')}
              >
                返回登录
              </button>
              <span className="lm-auth-switch__sep" aria-hidden="true" />
              <button
                type="button"
                className="lm-auth-switch__link"
                onClick={() =>
                  switchAuthMode(mode === 'register' ? 'forgot' : 'register')
                }
              >
                {mode === 'register' ? '忘记密码' : '立即注册'}
              </button>
            </>
          )}
        </div>

        <Divider className="lm-social-divider" margin="20px">
          或
        </Divider>
        <div className="lm-social-login" aria-label="第三方登录">
          <button
            type="button"
            className="lm-social-button lm-social-button--wechat"
            title="微信登录（即将接入）"
            aria-label="微信登录"
            onClick={() => Toast.info('微信登录将在后续接入')}
          >
            <WeChatIcon />
          </button>
          <button
            type="button"
            className="lm-social-button lm-social-button--qq"
            title={qqLoginEnabled ? '使用 QQ 扫码登录' : 'QQ 登录暂未开启'}
            aria-label="QQ 扫码登录"
            aria-busy={qqRedirecting}
            disabled={qqRedirecting}
            data-login-provider="qq"
            onClick={handleQQLogin}
          >
            {qqRedirecting ? (
              <span className="lm-social-loading" aria-hidden="true">…</span>
            ) : (
              <QQIcon />
            )}
          </button>
          <button
            type="button"
            className="lm-social-button lm-social-button--apple"
            title="Apple 登录（即将接入）"
            aria-label="Apple 登录"
            onClick={() => Toast.info('Apple 登录将在后续接入')}
          >
            <AppleIcon />
          </button>
        </div>

        {mode !== 'register' ? (
          <p className="lm-consent-notice">
            {mode === 'qr' ? '扫码登录' : mode === 'forgot' ? '继续操作' : '登录'}
            即表示您已阅读并同意
            <button
              type="button"
              className="lm-inline-link"
              onClick={() => setLegalDoc('terms')}
            >
              《用户协议》
            </button>
            和
            <button
              type="button"
              className="lm-inline-link"
              onClick={() => setLegalDoc('privacy')}
            >
              《隐私政策》
            </button>
          </p>
        ) : null}
      </div>

      <p className="lm-copyright">
        © {new Date().getFullYear()} {APP_TITLE}
      </p>

      <Modal
        className="lm-legal-modal"
        centered
        visible={legalDoc !== null}
        width={820}
        title={legalDoc ? LEGAL_DOCUMENTS[legalDoc].title : '协议文档'}
        onCancel={() => setLegalDoc(null)}
        footer={
          <Button theme="solid" type="primary" onClick={() => setLegalDoc(null)}>
            我知道了
          </Button>
        }
      >
        {legalDoc ? (
          <div className="lm-legal-modal__body">
            <LegalDocumentContent type={legalDoc} compact />
          </div>
        ) : null}
      </Modal>

      <Modal
        className="lm-qq-qr-modal"
        centered
        visible={qqQRVisible}
        width={430}
        title="QQ 扫码登录"
        onCancel={closeQQQRModal}
        footer={null}
      >
        <div className="lm-qq-qr-content">
          <div className="lm-qq-qr-lead">
            <span className="lm-qq-qr-badge" aria-hidden="true">
              <QQIcon />
            </span>
            <div>
              <strong>使用手机 QQ 扫码</strong>
              <span>确认授权后，当前页面会自动登录，无需跳转。</span>
            </div>
          </div>

          <div
            className={`lm-qq-qr-code ${qqQRInactive ? 'is-inactive' : ''}`}
          >
            {qqQRImage ? (
              <img src={qqQRImage} alt="QQ 扫码登录二维码" />
            ) : (
              <div className="lm-qq-qr-placeholder">
                {qqQRLoading ? (
                  <Spin />
                ) : (
                  <span>二维码暂不可用</span>
                )}
              </div>
            )}
            {qqQRInactive && qqQRImage ? (
              <div className="lm-qq-qr-mask" aria-hidden="true">
                <span>{qqQRStatus === 'expired' ? '二维码已过期' : '请刷新二维码'}</span>
              </div>
            ) : null}
          </div>

          <p
            className={`lm-qq-qr-status ${
              qqQRInactive
                ? 'is-error'
                : qqQRStatus === 'pending'
                  ? 'is-muted'
                  : ''
            }`}
            role="status"
            aria-live="polite"
          >
            {qqQRHint}
          </p>
          <p className="lm-qq-qr-expiry">
            二维码有效期 5 分钟，确认后仅可使用一次。
          </p>

          <div className="lm-qq-qr-actions">
            <Button
              theme="solid"
              type="primary"
              icon={<IconRefresh />}
              loading={qqQRLoading}
              onClick={() => void prepareQQQR()}
            >
              刷新二维码
            </Button>
            <Button
              theme="borderless"
              type="tertiary"
              loading={qqRedirecting}
              disabled={qqQRLoading}
              onClick={() => void redirectToQQAuthorize()}
            >
              改用 QQ 授权页登录
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
};

const QrTabIcon: React.FC = () => (
  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="12" y="2.5" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="2.5" y="12" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="12.5" y="12.5" width="1.8" height="1.8" rx=".4" fill="currentColor" />
    <rect x="15.7" y="12.5" width="1.8" height="1.8" rx=".4" fill="currentColor" />
    <rect x="12.5" y="15.7" width="1.8" height="1.8" rx=".4" fill="currentColor" />
    <rect x="15.7" y="15.7" width="1.8" height="1.8" rx=".4" fill="currentColor" />
  </svg>
);

const WeChatIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path
      d="M11.2 4.3c-4.5 0-8.2 3-8.2 6.7 0 2.1 1.2 4 3.2 5.2l-.8 2.7 3.1-1.6c.9.2 1.8.4 2.7.4 4.5 0 8.2-3 8.2-6.7s-3.7-6.7-8.2-6.7Z"
      fill="currentColor"
    />
    <circle cx="8.5" cy="9.4" r="1" fill="#fff" />
    <circle cx="13.7" cy="9.4" r="1" fill="#fff" />
    <path
      d="M19.6 10.9c-3.7 0-6.7 2.5-6.7 5.6s3 5.6 6.7 5.6c.8 0 1.5-.1 2.2-.3l2.6 1.3-.7-2.2c1.6-1 2.6-2.6 2.6-4.4 0-3.1-3-5.6-6.7-5.6Z"
      fill="currentColor"
      stroke="var(--lm-social-ring, #fff)"
      strokeWidth="1.2"
    />
    <circle cx="17.4" cy="15.2" r=".85" fill="#fff" />
    <circle cx="21.7" cy="15.2" r=".85" fill="#fff" />
  </svg>
);

const QQIcon: React.FC = () => (
  <svg viewBox="0 0 30 30" fill="none" aria-hidden="true">
    <path
      d="M15 3.2c-4.3 0-7.2 3.2-7.2 7.7 0 1.1.1 2.1.2 3.1-1.3 1.9-2.6 4.7-2.2 7 .3 1.7 1.6 2 2.7 1 .5 1.2 1.4 2.1 2.7 2.5 1.1.4 2.4.5 3.8.5s2.7-.1 3.8-.5c1.3-.4 2.2-1.3 2.7-2.5 1.1 1 2.4.7 2.7-1 .4-2.3-.9-5.1-2.2-7 .1-1 .2-2 .2-3.1 0-4.5-2.9-7.7-7.2-7.7Z"
      fill="#202124"
    />
    <ellipse cx="11.8" cy="11.8" rx="1.15" ry="1.35" fill="#fff" />
    <ellipse cx="18.2" cy="11.8" rx="1.15" ry="1.35" fill="#fff" />
    <circle cx="12.1" cy="12.1" r=".48" fill="#202124" />
    <circle cx="17.9" cy="12.1" r=".48" fill="#202124" />
    <path d="M15 13.4c1.2 0 2.1.7 2.1 1.4 0 .7-.9 1.4-2.1 1.4s-2.1-.7-2.1-1.4c0-.7.9-1.4 2.1-1.4Z" fill="#f6a623" />
    <path d="M10.9 19.2c1.2.8 2.6 1.2 4.1 1.2s2.9-.4 4.1-1.2c-.5 1.8-2 2.9-4.1 2.9s-3.6-1.1-4.1-2.9Z" fill="#fff" />
    <path d="M8.6 12.7c-1.7.7-2.8 2.3-3 4.1 1-.4 2.1-.8 3.1-.9l-.1-3.2Zm12.8 0c1.7.7 2.8 2.3 3 4.1-1-.4-2.1-.8-3.1-.9l.1-3.2Z" fill="#d93025" />
    <path d="M10.8 22.4c-.9.1-1.6.7-1.8 1.4.9.3 1.9.1 3-.4l-1.2-1Zm8.4 0c.9.1 1.6.7 1.8 1.4-.9.3-1.9.1-3-.4l1.2-1Z" fill="#f6a623" />
  </svg>
);

const AppleIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
    <path d="M20.9 14.8c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.5 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.3 3.2-2.5.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.8-1.1-2.8-4.5ZM18.4 6.6c.7-.9 1.2-2.1 1-3.3-1.1 0-2.4.7-3.2 1.6-.7.8-1.3 2-1.1 3.2 1.2.1 2.5-.6 3.3-1.5Z" />
  </svg>
);

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return requestMessage(error);
}

export default LoginForm;
