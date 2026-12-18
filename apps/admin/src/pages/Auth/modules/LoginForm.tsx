import React, { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Form, Toast, Typography } from "@douyinfe/semi-ui";
import {
  IconDesktop,
  IconHome,
  IconLock,
  IconMoon,
  IconShield,
  IconSun,
  IconUser,
} from "@douyinfe/semi-icons";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { login } from "@/store/authSlice";
import type { AppDispatch, RootState } from "@/store/store";
import {
  clearRememberMeInfo,
  getRememberMeInfo,
  setRememberMeInfo,
} from "@/utils/storage";
import { applyThemeModeWithTransition, getNextThemeMode } from "@/utils/theme";

const { Text } = Typography;

/** 应用名称，与左栏同源（.env 的 VITE_APP_TITLE） */
const APP_TITLE = import.meta.env.VITE_APP_TITLE || "鱼梦工具";

interface LoginFormValues {
  username: string;
  password: string;
}

/**
 * 登录页右栏：表单区
 *
 * 视觉上刻意保持克制——动画只在左栏，右栏负责「好看但安静」，
 * 保证输入焦点、错误提示这类功能性反馈不会被特效干扰。
 */
const LoginForm: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [shake, setShake] = useState(false);
  const [formApi, setFormApi] = useState<FormApi<LoginFormValues> | null>(null);

  const shakeTimer = useRef(0);
  const dispatch = useDispatch<AppDispatch>();
  const navigator = useNavigate();
  const location = useLocation();
  const { mode: themeMode } = useSelector((state: RootState) => state.theme);

  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);

  // 挂载后回填「记住我」的账号密码
  useEffect(() => {
    const savedInfo = getRememberMeInfo();
    if (!savedInfo) return;
    formApi?.setValues(savedInfo);
    setRememberMe(Boolean(savedInfo.rememberMe));
  }, [formApi]);

  const handleSubmit = async (values: LoginFormValues) => {
    setLoading(true);
    setErrorMessage("");

    try {
      if (rememberMe) {
        setRememberMeInfo({
          username: values.username,
          password: values.password,
          rememberMe: true,
        });
      } else {
        clearRememberMeInfo();
      }

      const data = await dispatch(login(values)).unwrap();

      if (data) {
        // 跳回登录前的来源页面（由 RequireAuth 守卫记录），无来源则回首页
        const from = (location.state as { from?: string } | null)?.from;
        navigator(from || "/", { replace: true });
      }
    } catch (error) {
      // 请求层已经弹过 Toast，这里只做表单内的轻量提示 + 抖动反馈。
      // 后端抛出的 payload 形状不固定（字符串 / { message } / 其他对象），统一收敛成字符串，
      // 否则把对象塞进 state 再渲染会直接让 React 抛错。
      const candidate = error as
        | string
        | {
            message?: unknown;
            msg?: unknown;
            response?: { data?: { msg?: unknown } };
          }
        | null;
      const raw =
        typeof candidate === "string"
          ? candidate
          : candidate?.response?.data?.msg ??
            candidate?.msg ??
            candidate?.message;
      const message =
        typeof raw === "string" && raw.trim() ? raw : "登录失败，请检查账号或密码";

      setErrorMessage(message);
      setShake(true);
      shakeTimer.current = window.setTimeout(() => setShake(false), 460);
    } finally {
      setLoading(false);
    }
  };

  const themeIcon =
    themeMode === "system" ? (
      <IconDesktop />
    ) : themeMode === "dark" ? (
      <IconMoon />
    ) : (
      <IconSun />
    );

  return (
    <section className="lm-panel">
      <div className="lm-panel__actions">
        <Button
          theme="borderless"
          type="tertiary"
          icon={themeIcon}
          aria-label="切换主题（亮色 / 暗色 / 跟随系统）"
          onClick={(e) =>
            applyThemeModeWithTransition(getNextThemeMode(themeMode), dispatch, {
              x: e.clientX,
              y: e.clientY,
            })
          }
        />
        <Button
          theme="borderless"
          type="tertiary"
          icon={<IconHome />}
          aria-label="返回首页"
          onClick={() => window.open('https://home.fishdream.xyz:10443', '_blank', 'noopener,noreferrer')}
        />
      </div>

      <div className={`lm-card${shake ? " lm-card--shake" : ""}`}>
        <header className="lm-card__head">
          <h2 className="lm-card__title">欢迎回来</h2>
          <p className="lm-card__desc">
            登录 {APP_TITLE}，继续你的创作与效率之旅
          </p>
        </header>

        {errorMessage ? (
          <div className="lm-alert" role="alert">
            <IconShield />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <Form<LoginFormValues>
          className="lm-form"
          getFormApi={setFormApi}
          onSubmit={handleSubmit}
          initValues={{ username: "", password: "" }}
        >
          <Form.Input
            field="username"
            label="账号"
            size="large"
            prefix={<IconUser />}
            placeholder="请输入用户名"
            autoComplete="username"
            rules={[{ required: true, message: "请输入用户名" }]}
          />
          <Form.Input
            field="password"
            label="密码"
            size="large"
            mode="password"
            prefix={<IconLock />}
            placeholder="请输入密码"
            autoComplete="current-password"
            rules={[{ required: true, message: "请输入密码" }]}
          />

          <div className="lm-form__row">
            <Checkbox
              checked={rememberMe}
              onChange={(e) => setRememberMe(Boolean(e.target.checked))}
            >
              记住我
            </Checkbox>
            {/* 目前没有自助找回密码的后端接口，先给出明确指引，避免「假链接」 */}
            <Text
              className="lm-link"
              role="button"
              tabIndex={0}
              onClick={() =>
                Toast.info({ content: "请联系系统管理员重置密码", duration: 3 })
              }
            >
              忘记密码？
            </Text>
          </div>

          <Button
            className="lm-submit"
            htmlType="submit"
            theme="solid"
            type="primary"
            size="large"
            block
            loading={loading}
          >
            登录
          </Button>
        </Form>

        <footer className="lm-card__footer">
          登录即代表你同意服务条款与隐私政策
          <br />© {new Date().getFullYear()} {APP_TITLE}
        </footer>
      </div>
    </section>
  );
};

export default LoginForm;
