import React from "react";
import { Modal, Button } from "@douyinfe/semi-ui";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { resetAuthStore } from "@/store/authSlice";

interface LogoutModalProps {
  visible: boolean;
  message: string;
  onClose: () => void;
}

/**
 * 登录过期提示。
 *
 * ⚠️ 这里**不做跳转倒计时**（原实现是 5 秒后自动跳登录页）。
 * 原因：token 过期时 useUserMenu 每 3 秒重试一次、每次都会重新弹这个框并把
 * 倒计时重置回 5 秒，于是它永远走不到 0，用户也就永远停在原页面。
 * 现在跳转由路由守卫兜底（收到 401 时拦截器已经清掉登录态，守卫当帧就重定向），
 * 这个框只负责说明原因，「重新登录」按钮退化成手动关掉它。
 */
const LogoutModal: React.FC<LogoutModalProps> = ({ visible, message, onClose }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const handleReLogin = () => {
    // 幂等：守卫多半已经把我们送到登录页了，这里只是保证「状态干净 + 关闭弹窗」
    dispatch(resetAuthStore());
    onClose();
    navigate("/auth/login", { replace: true });
  };

  return (
    <Modal
      title="登录已过期"
      visible={visible}
      maskClosable={false}
      centered
      closable={false}
      footer={
        <div style={{ textAlign: "right" }}>
          <Button type="primary" theme="solid" onClick={handleReLogin}>
            重新登录
          </Button>
        </div>
      }
    >
      <p>{message || "您的登录已过期，请重新登录"}</p>
    </Modal>
  );
};

export default LogoutModal;
