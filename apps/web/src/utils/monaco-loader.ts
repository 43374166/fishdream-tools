// src/utils/monaco-loader.ts
import * as monaco from 'monaco-editor';
import { registerMonacoThemeApplier } from './theme';

// 定义主题类型
type EditorTheme = 'light' | 'dark';

// 注册 Markdown 语言和配置语法高亮
export const registerMarkdownLanguage = () => {
  monaco.languages.register({ id: 'markdown' });

  monaco.languages.setMonarchTokensProvider('markdown', {
    defaultToken: '',
    tokenPostfix: '.md',
    escapes: /\\(?:[\\`*{}[\]()#+\-.!_>])/,

    tokenizer: {
      root: [
        // 标题
        [/^#{1,6}\s.*$/, 'keyword'],
        // 代码块
        [/^\s*```[\s\S]*?```$/, 'predefined'],
        // 列表
        [/^\s*[\*\+-]\s/, 'list'],
        [/^\s*\d+\.\s/, 'list'],
        // 表格
        [/^\s*\|.*?\|.*?$/, 'table'],
        // 粗体、斜体
        [/\*\*(.+?)\*\*/, 'strong'],
        [/\*(.+?)\*/, 'emphasis'],
        [/_(.+?)_/, 'emphasis'],
        [/`([^`]+)`/, 'variable'],
        // 链接和图片
        [/!?\[.*?\]\(.*?\)/, 'string'],
        // 内联代码
        [/`[^`]+`/, 'variable'],
        // 其他文本
        [/[^\s]+/, ''],
        [/\s+/, 'white'],
      ],
    },
  });
};

// 定义编辑器主题
export const defineEditorThemes = () => {
  // Light 主题
  monaco.editor.defineTheme('markdown-light-theme', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '000080', fontStyle: 'bold' },
      { token: 'predefined', foreground: '008000' },
      { token: 'list', foreground: '800080' },
      { token: 'strong', foreground: '000000', fontStyle: 'bold' },
      { token: 'emphasis', foreground: '000000', fontStyle: 'italic' },
      { token: 'variable', foreground: '007f7f' },
      { token: 'string', foreground: '008000' },
      { token: 'white', foreground: 'bbbbbb' },
    ],
    colors: {
      'editor.foreground': '#000000',
      'editor.background': '#ffffff',
      'editorLineNumber.foreground': '#237893',
      'editorLineNumber.activeForeground': '#0f618c',
      'editorCursor.foreground': '#000000',
      'editor.selectionBackground': '#add6ff',
      'editor.inactiveSelectionBackground': '#e5ebf1',
      'editorIndentGuide.background': '#d3d3d3',
      'editorIndentGuide.activeBackground': '#939393',
      'editor.lineHighlightBackground': '#f5f5f5',
      'editor.lineHighlightBorder': '#eeeeee',
    },
  });

  // Dark 主题
  monaco.editor.defineTheme('markdown-dark-theme', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '569cd6', fontStyle: 'bold' },
      { token: 'predefined', foreground: '4ec9b0' },
      { token: 'list', foreground: 'c586c0' },
      { token: 'strong', foreground: 'ffffff', fontStyle: 'bold' },
      { token: 'emphasis', foreground: 'ffffff', fontStyle: 'italic' },
      { token: 'variable', foreground: '9cdcfe' },
      { token: 'string', foreground: 'ce9178' },
      { token: 'white', foreground: '555555' },
    ],
    colors: {
      'editor.foreground': '#d4d4d4',
      'editor.background': '#1e1e1e',
      'editorLineNumber.foreground': '#858585',
      'editorLineNumber.activeForeground': '#c6c6c6',
      'editorCursor.foreground': '#ffffff',
      'editor.selectionBackground': '#264f78',
      'editor.inactiveSelectionBackground': '#3a3d41',
      'editorIndentGuide.background': '#404040',
      'editorIndentGuide.activeBackground': '#707070',
      'editor.lineHighlightBackground': '#282828',
      'editor.lineHighlightBorder': '#282828',
    },
  });

  // Monaco 已加载并注册好主题：把 App 当前的主题（可能是在 Monaco 加载前就切换好的）
  // 同步到编辑器上。theme.ts 不再静态 import monaco-editor，首屏因此少了几 MB。
  registerMonacoThemeApplier((theme) => {
    monaco.editor.setTheme(theme);
  });
};

// 获取编辑器默认配置
export const getEditorDefaultOptions = (theme: EditorTheme): monaco.editor.IStandaloneEditorConstructionOptions => ({
  language: 'markdown',
  theme: `markdown-${theme}-theme`,
  minimap: {
    enabled: true,
    renderCharacters: false,
    showSlider: 'always',
  },
  lineNumbers: 'on',
  wordWrap: 'on',
  fontSize: 14,
  scrollBeyondLastLine: true,
  automaticLayout: true,
  quickSuggestions: false,
  parameterHints: { enabled: false },
  hover: { enabled: false },
  formatOnType: false,
  formatOnPaste: false,
  renderWhitespace: 'none',
  folding: true,
  lineDecorationsWidth: 10,
  lineNumbersMinChars: 3,
  scrollbar: {
    verticalScrollbarSize: 3,
    horizontalScrollbarSize: 3,
    useShadows: false,
    verticalHasArrows: false,
    horizontalHasArrows: false,
    alwaysConsumeMouseWheel: false,
  },
  padding: { top: 8, bottom: 8 },
  cursorBlinking: 'smooth',
  cursorSmoothCaretAnimation: 'on',
  cursorStyle: 'line',
  smoothScrolling: true,
  mouseWheelScrollSensitivity: 1,
  mouseWheelZoom: true,
  bracketPairColorization: {
    enabled: true,
    independentColorPoolPerBracketType: true,
  },
  guides: {
    indentation: true,
    highlightActiveIndentation: true,
    bracketPairs: true,
  },
  fontFamily: "'Microsoft YaHei', 'PingFang SC', 'Hiragino Sans GB', sans-serif",
  unicodeHighlight: {
    ambiguousCharacters: false,
  },
});

// 初始化 Monaco 编辑器字体设置
export const setupMonacoFonts = () => {
  const style = document.createElement('style');
  style.innerHTML = `
    .monaco-editor * {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
    }
  `;
  document.head.appendChild(style);
};
