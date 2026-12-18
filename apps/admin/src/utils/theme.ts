import { Dispatch } from "redux";
import { setTheme, setThemeMode, setPrimaryColor, setBorderRadius, ThemeMode, RadiusSize } from "@/store/themeSlice";
import { setLayoutMode } from "@/store/layoutSlice";
import { setLocale } from "@/store/localeSlice";

const MODE_KEY = "themeMode";
const COLOR_KEY = "primaryColor";
const RADIUS_KEY = "borderRadius";

/** 主题模式的循环顺序：点一次切到下一个 */
export const THEME_MODE_ORDER: ThemeMode[] = ["light", "dark", "system"];

/** 取下一个主题模式（顶栏和登录页共用，保证两处行为一致） */
export const getNextThemeMode = (mode: ThemeMode): ThemeMode => {
  const index = THEME_MODE_ORDER.indexOf(mode);
  return THEME_MODE_ORDER[(index + 1) % THEME_MODE_ORDER.length];
};

// 预设主题色板（Soybean Admin 同款思路）
export const PRESET_COLORS = ["#54A9FF", "#3370ff", "#00b42a", "#ff7d00", "#f53f3f", "#722ed1", "#14c9c9"];

// 全局圆角预设：覆盖 Semi 的小/中/大圆角 CSS 变量
const RADIUS_PRESETS: Record<RadiusSize, { small: string; medium: string; large: string }> = {
  small: { small: "2px", medium: "4px", large: "8px" },
  medium: { small: "3px", medium: "6px", large: "12px" },
  large: { small: "6px", medium: "12px", large: "20px" },
};

// 检测系统主题
export const detectSystemTheme = (): "light" | "dark" => {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

// 解析实际亮暗
export const resolveTheme = (mode: ThemeMode): "light" | "dark" => {
  if (mode === "system") return detectSystemTheme();
  return mode;
};

// 十六进制颜色混合（ratio 为白色占比 0-1）
const mixWhite = (hex: string, ratio: number): string => {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  const mix = (c: number) => Math.round(c + (255 - c) * ratio);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
};

/**
 * 通知 Monaco 切换编辑器主题。
 *
 * ⚠️ 重要（首屏体积）：这里**绝对不能**写 `import * as monaco from "monaco-editor"`。
 * monaco-editor 压缩后仍有数 MB，而 theme.ts 位于首屏依赖链上
 * （main.tsx -> App.tsx -> utils/theme.ts），一旦静态引入，
 * 整个 Monaco 会被打进 entry/vendor，首屏体积直接爆炸。
 *
 * 正确做法：Monaco 是单例，谁在用谁负责注册（见 utils/monaco-loader.ts 的
 * registerMonacoInstance）。主题切换时如果 Monaco 还没被加载，就只更新一个
 * 待应用的主题名，等 Monaco 真正加载时再套用。
 */
let pendingMonacoTheme: string | null = null;
let monacoThemeApplier: ((theme: string) => void) | null = null;

/** 由 monaco-loader 在 Monaco 加载完成后调用，注册主题应用器 */
export const registerMonacoThemeApplier = (applier: (theme: string) => void) => {
  monacoThemeApplier = applier;
  if (pendingMonacoTheme) {
    applier(pendingMonacoTheme);
    pendingMonacoTheme = null;
  }
};

const syncMonacoTheme = (theme: "dark" | "light") => {
  const themeName = `markdown-${theme}-theme`;
  if (monacoThemeApplier) {
    monacoThemeApplier(themeName);
  } else {
    // Monaco 尚未加载/注册：记下来，加载后再应用
    pendingMonacoTheme = themeName;
  }
};

// 应用主题色（覆盖 Semi 的 CSS 变量，body 上内联优先级最高）
export const applyPrimaryColor = (color: string, dispatch: Dispatch) => {
  const body = document.body;
  body.style.setProperty("--semi-color-primary", color);
  body.style.setProperty("--semi-color-primary-hover", mixWhite(color, 0.15));
  body.style.setProperty("--semi-color-primary-active", mixWhite(color, 0.28));
  body.style.setProperty("--semi-color-primary-disabled", mixWhite(color, 0.6));
  body.style.setProperty("--semi-color-primary-light-hover", mixWhite(color, 0.88));
  body.style.setProperty("--semi-color-primary-light-active", mixWhite(color, 0.8));
  body.style.setProperty("--primary-color", color);

  localStorage.setItem(COLOR_KEY, color);
  dispatch(setPrimaryColor(color));
};

// 应用亮暗主题
export const applyTheme = (theme: "dark" | "light", dispatch: Dispatch) => {
  const body = document.body;

  if (theme === "dark") {
    body.setAttribute("theme-mode", "dark");
  } else {
    body.removeAttribute("theme-mode");
  }

  dispatch(setTheme(theme));

  // Monaco 未加载时只会记下待应用的主题，不会触发任何网络请求
  syncMonacoTheme(theme);
};

// 设置主题模式（亮/暗/跟随系统）
export const applyThemeMode = (mode: ThemeMode, dispatch: Dispatch) => {
  localStorage.setItem(MODE_KEY, mode);
  dispatch(setThemeMode(mode));
  applyTheme(resolveTheme(mode), dispatch);
};

/** View Transition API 的最小类型声明（TS 内置 lib 版本较旧，避免直接依赖全局类型）。 */
interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition: () => void;
}
type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

/** 圆形扩散过渡的圆心（一般是用户点击的按钮位置）。 */
export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

/** 过渡时长（毫秒）：太快看不出扩散，太慢会显得拖沓。 */
const THEME_TRANSITION_DURATION = 480;

const supportsViewTransition = (): boolean => {
  if (typeof document === "undefined") return false;
  return typeof (document as ViewTransitionDocument).startViewTransition === "function";
};

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 切换主题模式，并尽可能用 View Transition 做「从点击处圆形扩散」的过渡。
 *
 * 降级策略：浏览器不支持 View Transition、用户开启了「减少动态效果」、
 * 或新旧主题实际一致时，直接切换，不播动画。
 *
 * @param mode   目标模式（light / dark / system）
 * @param origin 圆形扩散的圆心（一般为点击按钮的 clientX/clientY）
 */
export const applyThemeModeWithTransition = (
  mode: ThemeMode,
  dispatch: Dispatch,
  origin?: ThemeTransitionOrigin
) => {
  const doc = document as ViewTransitionDocument;
  const nextTheme = resolveTheme(mode);
  const currentTheme: "light" | "dark" =
    document.body.getAttribute("theme-mode") === "dark" ? "dark" : "light";

  if (nextTheme === currentTheme || !supportsViewTransition() || prefersReducedMotion()) {
    applyThemeMode(mode, dispatch);
    return;
  }

  // 没有点击坐标时从右上角（主题按钮的位置）扩散
  const point = origin ?? { x: window.innerWidth - 48, y: 32 };
  const radius = Math.hypot(
    Math.max(point.x, window.innerWidth - point.x),
    Math.max(point.y, window.innerHeight - point.y)
  );

  const transition = doc.startViewTransition!(() => {
    applyThemeMode(mode, dispatch);
    // 注意：这里不能再 await requestAnimationFrame。
    // View Transition 执行 update callback 时会暂停渲染，rAF 很可能要等 callback
    // 返回后才触发，形成“等两帧”的死等；表现就是点主题后页面卡住、过一会才切换。
    // 主题色是挂在 body[theme-mode] 上的 CSS 变量，applyThemeMode 同步改完属性后，
    // 新快照就能拿到新配色，不需要等 React 再渲染一帧。
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${point.x}px ${point.y}px)`,
            `circle(${radius}px at ${point.x}px ${point.y}px)`
          ]
        },
        {
          duration: THEME_TRANSITION_DURATION,
          easing: "ease-in-out",
          pseudoElement: "::view-transition-new(root)"
        }
      );
    })
    .catch(() => {
      // 过渡被下一次切换打断时 ready 会 reject，忽略即可
    });
};

// 切换主题（兼容旧调用：亮暗直接切换）
export const toggleTheme = (currentTheme: string, dispatch: Dispatch) => {
  const next: ThemeMode = currentTheme === "light" ? "dark" : "light";
  applyThemeMode(next, dispatch);
};

// 应用全局圆角
export const applyBorderRadius = (size: RadiusSize, dispatch: Dispatch) => {
  const preset = RADIUS_PRESETS[size];
  const body = document.body;
  body.style.setProperty("--semi-border-radius-small", preset.small);
  body.style.setProperty("--semi-border-radius-medium", preset.medium);
  body.style.setProperty("--semi-border-radius-large", preset.large);

  localStorage.setItem(RADIUS_KEY, size);
  dispatch(setBorderRadius(size));
};

// 初始化主题（App 挂载时调用一次）
export const initTheme = (dispatch: Dispatch) => {
  // 兼容旧版本存储的 'theme' 键
  const legacyTheme = localStorage.getItem("theme");
  const savedMode =
    (localStorage.getItem(MODE_KEY) as ThemeMode) ||
    (legacyTheme === "dark" || legacyTheme === "light" ? (legacyTheme as ThemeMode) : "light");
  const savedColor = localStorage.getItem(COLOR_KEY) || "#3370ff";
  const savedRadius = (localStorage.getItem(RADIUS_KEY) as RadiusSize) || "medium";

  applyThemeMode(savedMode, dispatch);
  applyPrimaryColor(savedColor, dispatch);
  applyBorderRadius(savedRadius, dispatch);

  // 跟随系统时监听系统主题变化
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  const handleSystemThemeChange = () => {
    if (localStorage.getItem(MODE_KEY) === "system") {
      applyTheme(detectSystemTheme(), dispatch);
    }
  };
  mql.addEventListener("change", handleSystemThemeChange);

  return () => mql.removeEventListener("change", handleSystemThemeChange);
};

// 恢复默认设置（主题模式/主题色/圆角/布局/语言）
export const resetSettings = (dispatch: Dispatch) => {
  localStorage.removeItem(MODE_KEY);
  localStorage.removeItem(COLOR_KEY);
  localStorage.removeItem(RADIUS_KEY);
  localStorage.removeItem("layoutMode");

  applyThemeMode("light", dispatch);
  applyPrimaryColor("#3370ff", dispatch);
  applyBorderRadius("medium", dispatch);
  dispatch(setLayoutMode("side"));
  dispatch(setLocale("zh-CN"));
};
