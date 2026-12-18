import React from "react";
import LoginShowcase from "./modules/LoginShowcase";
import LoginForm from "./modules/LoginForm";
import "./index.scss";

/**
 * 登录页：左侧静态品牌区 + 右侧表单区。
 *
 * 左栏不再有任何动画/背景特效，比例与响应式断点见 index.scss。
 */
const Login: React.FC = () => (
  <div className="lm-page">
    <LoginShowcase />
    <LoginForm />
  </div>
);

export default Login;
