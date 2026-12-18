import React, { useEffect, useRef, useState } from 'react';
import { Button, Spin } from '@douyinfe/semi-ui';
import { useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { exchangeQQLogin } from '@/api/Auth';
import { setSessionTokens } from '@/store/authSlice';
import type { AppDispatch } from '@/store/store';
import './qq-callback.scss';

function errorMessage(error: unknown) {
  if (!error) return 'QQ 登录失败，请重新发起登录';
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return (
    candidate.response?.data?.msg ||
    candidate.message ||
    'QQ 登录失败，请重新发起登录'
  );
}

const QQ_QR_RESULT_MESSAGES: Record<string, string> = {
  cancelled: '已取消 QQ 授权，请返回电脑端刷新二维码',
  expired: '二维码已过期，请返回电脑端刷新二维码',
  state: '授权请求已失效，请返回电脑端刷新二维码',
  disabled: '该 QQ 绑定的账号已停用，请联系管理员',
  config: 'QQ 登录尚未配置或未启用，请联系管理员',
  qq: 'QQ 授权失败，请返回电脑端重试',
  server: 'QQ 登录失败，请返回电脑端重试',
};

const QQCallbackPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState('');
  const startedRef = useRef(false);
  const isQRResult = searchParams.get('qr') === '1';
  const qrStatus = searchParams.get('status') || '';
  const qrReason = searchParams.get('reason') || '';

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (isQRResult) return;
    const ticket = (searchParams.get('ticket') || '').trim();
    if (!ticket) {
      setError('缺少 QQ 登录凭证，请返回登录页重试');
      return;
    }
    exchangeQQLogin(ticket)
      .then((response) => {
        if (response.error || !response.data) {
          setError(errorMessage(response.error));
          return;
        }
        const token = response.data.token || response.data.accessToken;
        if (!token) {
          setError('QQ 登录响应缺少登录令牌，请重新登录');
          return;
        }
        dispatch(
          setSessionTokens({
            token,
            refreshToken: response.data.refreshToken,
          })
        );
        navigate(response.data.redirectPath || '/', { replace: true });
      })
      .catch((err) => {
        setError(errorMessage(err));
      });
  }, [dispatch, isQRResult, navigate, searchParams]);

  if (isQRResult) {
    const success = qrStatus === 'success';
    const message =
      QQ_QR_RESULT_MESSAGES[qrReason || qrStatus] ||
      'QQ 授权未完成，请返回电脑端刷新二维码重试';
    return (
      <div className="qq-callback-page">
        <section className="qq-callback-card" aria-live="polite">
          <span
            className={`qq-callback-logo ${
              success ? 'is-success' : 'is-error'
            }`}
            aria-hidden="true"
          >
            {success ? '✓' : '!'}
          </span>
          <h1>{success ? 'QQ 授权成功' : 'QQ 授权未完成'}</h1>
          <p>
            {success
              ? '请回到电脑端登录页面，系统会自动完成登录。现在可以关闭此页面。'
              : message}
          </p>
          {!success ? (
            <Button
              theme="solid"
              type="primary"
              size="large"
              onClick={() => navigate('/auth/login', { replace: true })}
            >
              返回登录
            </Button>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div className="qq-callback-page">
      <section className="qq-callback-card" aria-live="polite">
        <span className="qq-callback-logo" aria-hidden="true">
          QQ
        </span>
        {error ? (
          <>
            <h1>QQ 登录失败</h1>
            <p>{error}</p>
            <Button
              theme="solid"
              type="primary"
              size="large"
              onClick={() => navigate('/auth/login', { replace: true })}
            >
              返回登录
            </Button>
          </>
        ) : (
          <>
            <Spin size="large" />
            <h1>正在完成 QQ 登录</h1>
            <p>正在验证 QQ 授权并创建登录会话，请稍候…</p>
          </>
        )}
      </section>
    </div>
  );
};

export default QQCallbackPage;
