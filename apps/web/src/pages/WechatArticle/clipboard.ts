import DOMPurify from 'dompurify';
import juice from 'juice';
import { sanitizeWechatHtml } from '@/api/WechatArticle';
import {
  normalizeRichEditorHtml,
  prepareRichEditorHtmlForCopy,
  renderRichArticleHtml,
  renderStoryRichArticleHtml,
  richArticlePlainText,
} from './render';
import {
  isAllowedWechatImageUrl,
  type RichArticleDoc,
} from './schema';
import { buildWechatThemeCss, getWechatTheme } from './themes';
import { normalizeLinkHref } from './editorTools';

const ALLOWED_TAGS = [
  'section',
  'h1',
  'h2',
  'h3',
  'h4',
  'p',
  'blockquote',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'u',
  's',
  'code',
  'pre',
  'a',
  'br',
  'span',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
];

const SAFE_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'line-height',
  'letter-spacing',
  'text-align',
  'text-decoration',
  'text-indent',
  'text-decoration-line',
  'word-break',
  'white-space',
  'vertical-align',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-width',
  'border-style',
  'border-radius',
  'border-collapse',
  'border-spacing',
  'table-layout',
  'width',
  'min-width',
  'max-width',
  'height',
  'box-sizing',
  'overflow',
  'overflow-x',
  'overflow-y',
  'list-style-type',
  'list-style-position',
  'opacity',
  'box-shadow',
  'display',
]);

const UNSAFE_CSS_VALUE =
  /(url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|var\s*\()/i;

export interface WechatClipboardPayload {
  html: string;
  plainText: string;
  warning?: string;
}

export interface ClipboardWriteResult {
  ok: boolean;
  method: 'clipboard' | 'execCommand' | 'manual';
  error?: string;
}

export async function buildWechatClipboardPayload(
  doc: RichArticleDoc,
  options: {
    onStage?: (stage: string) => void;
    skipBackend?: boolean;
  } = {}
): Promise<WechatClipboardPayload> {
  const normalizedEditorHtml = normalizeRichEditorHtml(doc.html);
  const parsedEditor = new DOMParser().parseFromString(
    `<body>${normalizedEditorHtml}</body>`,
    'text/html'
  );
  const hasContent =
    Boolean(parsedEditor.body.textContent?.replace(/\u00a0/g, ' ').trim()) ||
    Boolean(parsedEditor.body.querySelector('img'));
  if (!hasContent) {
    throw new Error('请先输入正文内容或插入图片');
  }

  options.onStage?.('正在按模板渲染 HTML…');
  const copyEditorHtml = prepareRichEditorHtmlForCopy(
    normalizedEditorHtml,
    doc.assets
  );
  // gradient 主题 ID 仅用于兼容旧草稿，实际排版为无渐变暖纸随笔。
  const storyTheme = doc.theme === 'gradient';
  const rawHtml = storyTheme
    ? renderStoryRichArticleHtml(doc.title, copyEditorHtml, {
        includeTitle: true,
      })
    : renderRichArticleHtml(doc.title, copyEditorHtml, {
        includeTitle: false,
      });
  const themeCss = buildWechatThemeCss(
    doc.theme,
    '.wx-official-article',
    doc.themeConfig
  );
  const preparedHtml =
    storyTheme
      ? markWechatStoryMotion(rawHtml)
      : rawHtml;

  options.onStage?.('正在用 Juice 内联样式…');
  const inlined = juice.inlineContent(preparedHtml, themeCss, {
    applyStyleTags: false,
    removeStyleTags: false,
    preserveImportant: false,
    applyWidthAttributes: false,
    applyHeightAttributes: false,
    applyAttributesTableElements: false,
    xmlMode: false,
  });

  options.onStage?.('正在清洗 HTML 并校验图片…');
  let finalHtml = cleanWechatHtmlLocal(inlined);
  let warning: string | undefined;

  if (!options.skipBackend) {
    options.onStage?.('正在进行服务端安全校验…');
    const response = await sanitizeWechatHtml({ html: finalHtml });
    if (response.data?.html) {
      finalHtml = cleanWechatHtmlLocal(response.data.html);
    } else {
      const status = axiosStatus(response.error);
      if (
        !response.error ||
        status === undefined ||
        status === 404 ||
        status >= 500
      ) {
        warning = '服务端二次校验暂时不可用，已使用本地清洗结果';
      } else {
        throw new Error(
          apiErrorMessage(response.error, '服务端 HTML 安全校验失败')
        );
      }
    }
  }

  if (storyTheme) {
    finalHtml = injectWechatStoryMotion(finalHtml, doc.themeConfig);
  }

  return {
    html: finalHtml,
    plainText: richArticlePlainText(
      doc.title,
      normalizedEditorHtml,
      { includeTitle: storyTheme }
    ),
    warning,
  };
}

export async function writeWechatClipboard(
  html: string,
  plainText: string
): Promise<ClipboardWriteResult> {
  let clipboardError = '';
  try {
    if (
      navigator.clipboard?.write &&
      typeof ClipboardItem !== 'undefined'
    ) {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return { ok: true, method: 'clipboard' };
    }
  } catch (error) {
    clipboardError =
      error instanceof Error ? error.message : 'Clipboard API 写入失败';
  }

  if (copyHtmlWithExecCommand(html)) {
    return { ok: true, method: 'execCommand' };
  }
  return {
    ok: false,
    method: 'manual',
    error:
      clipboardError ||
      '浏览器限制了自动复制，请手动全选复制预览区内容',
  };
}

export function copyHtmlWithExecCommand(html: string) {
  const container = document.createElement('section');
  container.contentEditable = 'true';
  container.setAttribute('aria-hidden', 'true');
  Object.assign(container.style, {
    position: 'fixed',
    left: '-99999px',
    top: '0',
    width: '760px',
    opacity: '0',
    pointerEvents: 'none',
  });
  container.innerHTML = html;
  document.body.appendChild(container);

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(container);
  selection?.removeAllRanges();
  selection?.addRange(range);

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  selection?.removeAllRanges();
  container.remove();
  return copied;
}

export function selectElementContents(element: HTMLElement | null) {
  if (!element) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

export function cleanWechatHtmlLocal(input: string) {
  const purified = DOMPurify.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: [
      'style',
      'src',
      'alt',
      'href',
      'title',
      'target',
      'rel',
      'colspan',
      'rowspan',
      'scope',
      'data-wx-motion',
    ],
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
    FORBID_TAGS: [
      'script',
      'style',
      'link',
      'iframe',
      'object',
      'embed',
      'form',
      'input',
      'button',
      'svg',
      'math',
      'meta',
      'div',
      'figure',
    ],
    FORBID_ATTR: ['id', 'class', 'onerror', 'onload', 'onclick'],
    // 主题动效标记只允许下面 sanitizeElementAttributes 白名单中的两个值；
    // DOMPurify 先放行 data-*，随后统一清理，避免放宽最终输出。
    ALLOW_DATA_ATTR: true,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    KEEP_CONTENT: true,
  });

  const parsed = new DOMParser().parseFromString(
    `<body>${purified}</body>`,
    'text/html'
  );
  const body = parsed.body;
  const allowedTagSet = new Set(ALLOWED_TAGS);

  Array.from(body.querySelectorAll('*')).forEach((element) => {
    const tag = element.tagName.toLowerCase();
    if (!allowedTagSet.has(tag)) {
      element.replaceWith(...Array.from(element.childNodes));
      return;
    }
    sanitizeElementAttributes(element, tag);
  });

  if (
    body.children.length !== 1 ||
    body.firstElementChild?.tagName !== 'SECTION'
  ) {
    const wrapper = parsed.createElement('section');
    while (body.firstChild) {
      wrapper.appendChild(body.firstChild);
    }
    body.appendChild(wrapper);
  }
  return body.innerHTML;
}

function sanitizeElementAttributes(element: Element, tag: string) {
  const style = sanitizeInlineStyle(element.getAttribute('style') || '');
  const alt = tag === 'img' ? element.getAttribute('alt') || '' : '';
  const src = tag === 'img' ? element.getAttribute('src') || '' : '';
  const rawHref = tag === 'a' ? element.getAttribute('href') || '' : '';
  const href = tag === 'a' ? normalizeLinkHref(rawHref) : '';
  const title =
    tag === 'a'
      ? (element.getAttribute('title') || '').trim().slice(0, 160)
      : '';
  const colspan =
    tag === 'th' || tag === 'td'
      ? sanitizeTableSpan(element.getAttribute('colspan'))
      : '';
  const rowspan =
    tag === 'th' || tag === 'td'
      ? sanitizeTableSpan(element.getAttribute('rowspan'))
      : '';
  const scope =
    tag === 'th'
      ? sanitizeTableScope(element.getAttribute('scope'))
      : '';
  const motion =
    tag === 'section'
      ? sanitizeMotionMarker(element.getAttribute('data-wx-motion'))
      : '';

  if (tag === 'img') {
    if (!isAllowedWechatImageUrl(src)) {
      throw new Error('正文图片必须来自微信素材 CDN（mmbiz.qpic.cn）');
    }
  }

  Array.from(element.attributes).forEach((attr) => {
    element.removeAttribute(attr.name);
  });
  if (tag === 'a' && !href) {
    element.replaceWith(...Array.from(element.childNodes));
    return;
  }
  if (style) {
    element.setAttribute('style', style);
  }
  if (tag === 'img') {
    element.setAttribute('src', src);
    element.setAttribute('alt', alt.trim().slice(0, 120));
  } else if (tag === 'a') {
    element.setAttribute('href', href);
    if (/^https?:\/\//i.test(href)) {
      element.setAttribute('target', '_blank');
      element.setAttribute('rel', 'noopener noreferrer');
    }
    if (title) element.setAttribute('title', title);
  } else if (tag === 'th' || tag === 'td') {
    if (colspan) element.setAttribute('colspan', colspan);
    if (rowspan) element.setAttribute('rowspan', rowspan);
    if (scope) element.setAttribute('scope', scope);
  }
  if (motion) element.setAttribute('data-wx-motion', motion);
}

function sanitizeMotionMarker(raw: string | null) {
  const value = (raw || '').trim().toLowerCase();
  return value === 'divider' || value === 'title-mark' ? value : '';
}

function markWechatStoryMotion(html: string) {
  const parsed = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  );
  parsed.body
    .querySelectorAll('section.wx-divider')
    .forEach((divider) => {
      divider.setAttribute('data-wx-motion', 'divider');
    });
  parsed.body
    .querySelectorAll('section.wx-title-mark')
    .forEach((mark) => {
      mark.setAttribute('data-wx-motion', 'title-mark');
    });
  return parsed.body.innerHTML;
}

/**
 * WeChat strips `<style>` and `@keyframes`, but keeps inline SVG with SMIL in
 * most clients. Inject trusted SVG only after every HTML sanitizer pass so the
 * general sanitizer whitelist never needs to accept arbitrary SVG.
 */
function injectWechatStoryMotion(
  html: string,
  themeConfig?: string
) {
  const theme = getWechatTheme('gradient', themeConfig);
  const { primary, accent, border } = theme.colors;
  const radius = theme.radius ?? 12;
  const parsed = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  );
  const body = parsed.body;

  body.querySelectorAll('h2, h3, h4').forEach((heading) => {
    if (!heading.textContent?.trim()) return;
    const template = parsed.createElement('template');
    template.innerHTML = buildHeadingStarSvg(primary);
    const star = template.content.firstElementChild;
    if (star) heading.insertBefore(star, heading.firstChild);
  });

  const dividerHtml = buildAnimatedDividerHtml(
    accent,
    border,
    radius
  );
  body
    .querySelectorAll('section[data-wx-motion="divider"]')
    .forEach((divider) => {
      const template = parsed.createElement('template');
      template.innerHTML = dividerHtml;
      const replacement = template.content.firstElementChild;
      if (replacement) divider.replaceWith(replacement);
    });

  body.querySelectorAll('[data-wx-motion]').forEach((element) => {
    element.removeAttribute('data-wx-motion');
  });
  return body.innerHTML;
}

function buildHeadingStarSvg(primary: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;width:15px;height:15px;margin:0 7px 0 0;vertical-align:-1px;overflow:visible;">
<g>
<animateTransform attributeName="transform" attributeType="XML" type="rotate" from="0 12 12" to="360 12 12" dur="8s" repeatCount="indefinite"></animateTransform>
<path d="M12 1.8L14.6 9.4L22.2 12L14.6 14.6L12 22.2L9.4 14.6L1.8 12L9.4 9.4Z" fill="${primary}">
<animate attributeName="opacity" values="0.58;1;0.58" dur="2.8s" repeatCount="indefinite"></animate>
</path>
</g>
</svg>`;
}

function buildAnimatedDividerHtml(
  accent: string,
  border: string,
  radius: number
) {
  const cornerRadius = Math.max(0, Math.min(radius / 5, 2.4));
  return `<section style="margin:0 0 48px;padding:0;text-align:center;font-size:0;line-height:0;background-color:transparent;">
<span style="display:inline-block;width:41%;height:1px;vertical-align:middle;background-color:${border};"></span>
<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;width:16px;height:16px;vertical-align:middle;margin:0 10px;overflow:visible;">
<g>
<animateTransform attributeName="transform" attributeType="XML" type="rotate" from="0 12 12" to="360 12 12" dur="10s" repeatCount="indefinite"></animateTransform>
<rect x="8.2" y="8.2" width="7.6" height="7.6" rx="${cornerRadius.toFixed(1)}" fill="${accent}" transform="rotate(45 12 12)">
<animate attributeName="opacity" values="0.55;1;0.55" dur="2.8s" repeatCount="indefinite"></animate>
</rect>
</g>
</svg>
<span style="display:inline-block;width:41%;height:1px;vertical-align:middle;background-color:${border};"></span>
</section>`;
}

function sanitizeTableSpan(raw: string | null) {
  if (!raw) return '';
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 50) return '';
  return String(value);
}

function sanitizeTableScope(raw: string | null) {
  const value = (raw || '').trim().toLowerCase();
  return ['row', 'col', 'rowgroup', 'colgroup'].includes(value)
    ? value
    : '';
}

function sanitizeInlineStyle(raw: string) {
  if (!raw.trim()) return '';
  const safe: string[] = [];
  splitCssDeclarations(raw).forEach((declaration) => {
    const index = declaration.indexOf(':');
    if (index <= 0) return;
    const prop = declaration.slice(0, index).trim().toLowerCase();
    let value = declaration.slice(index + 1).trim();
    value = value.replace(/\s*!important\s*$/i, '').trim();
    if (!SAFE_STYLE_PROPERTIES.has(prop)) return;
    if (!value || /[\\<>]/.test(value) || UNSAFE_CSS_VALUE.test(value)) {
      return;
    }
    if (
      prop === 'display' &&
      !/^(block|inline|inline-block|flex|table|table-cell|none)$/i.test(value)
    ) {
      return;
    }
    safe.push(`${prop}: ${value}`);
  });
  return safe.join('; ');
}

function splitCssDeclarations(raw: string) {
  const result: string[] = [];
  let current = '';
  let quote = '';
  let parenDepth = 0;
  let escaped = false;

  for (const char of raw) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      current += char;
      escaped = true;
      continue;
    }
    if (quote) {
      current += char;
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') {
      parenDepth += 1;
      current += char;
      continue;
    }
    if (char === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += char;
      continue;
    }
    if (char === ';' && parenDepth === 0) {
      if (current.trim()) result.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

function axiosStatus(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;
  const response = (error as { response?: { status?: number } }).response;
  return typeof response?.status === 'number' ? response.status : undefined;
}

function apiErrorMessage(error: unknown, fallback: string) {
  if (!error) return fallback;
  const value = error as {
    message?: string;
    response?: { data?: { msg?: string; message?: string } };
  };
  return (
    value.response?.data?.msg ||
    value.response?.data?.message ||
    value.message ||
    fallback
  );
}
