import { useCallback } from 'react';
import { Modal } from '@douyinfe/semi-ui';
import { useLocation, useNavigate } from 'react-router-dom';
import { LOGIN_PATH } from '@/routes/guards';
import { useAuthed } from '@/hooks/useAuthState';

export function useLoginGuard() {
  const authed = useAuthed();
  const navigate = useNavigate();
  const location = useLocation();

  const requireLogin = useCallback(
    (action = '此功能') => {
      if (authed) return true;
      Modal.confirm({
        title: '登录后继续',
        content: `${action}需要登录账号。是否现在前往登录？登录成功后会自动返回当前页面。`,
        okText: '去登录',
        cancelText: '暂不登录',
        onOk: () => {
          navigate(LOGIN_PATH, {
            state: { from: location.pathname + location.search },
          });
        },
      });
      return false;
    },
    [authed, location.pathname, location.search, navigate]
  );

  return { authed, requireLogin };
}
