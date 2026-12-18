import DOMPurify from 'dompurify';
import { normalizeLinkHref } from './editorTools';

interface RenderOptions {
  forCopy?: boolean;
}

export function renderArticleHtml(
  doc: Api.WechatArticle.ArticleDoc,
  options: RenderOptions = {}
) {
  const title = doc.title.trim() || '未命名文章';
  const blocks = doc.blocks.map((block) =>
    renderBlock(block, doc.assets, Boolean(options.forCopy))
  );
  return [
    '<section class="wx-official-article">',
    `<section class="wx-title-block"><h1 class="wx-title">${escapeHtml(
      title
    )}</h1><section class="wx-title-mark"></section></section>`,
    ...blocks,
    '</section>',
  ].join('');
}

export function plainTextFromDoc(doc: Api.WechatArticle.ArticleDoc) {
  const parts: string[] = [doc.title.trim() || '未命名文章'];
  doc.blocks.forEach((block) => {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
      case 'quote':
        if (block.text.trim()) parts.push(block.text.trim());
        break;
      case 'list': {
        const items = block.items
          .map((item) => item.trim())
          .filter(Boolean);
        if (items.length > 0) {
          parts.push(
            items
              .map((item, index) =>
                block.ordered ? `${index + 1}. ${item}` : `- ${item}`
              )
              .join('\n')
          );
        }
        break;
      }
      case 'image': {
        const asset = doc.assets[block.assetId];
        const caption = block.caption?.trim();
        parts.push(
          caption
            ? `[图片] ${caption}`
            : asset
              ? `[图片] ${asset.filename}`
              : '[图片]'
        );
        break;
      }
      case 'divider':
        parts.push('---');
        break;
      default:
        break;
    }
  });
  return parts.join('\n\n');
}

export function blocksToEditorHtml(
  blocks: Api.WechatArticle.Block[],
  assets: Record<string, Api.WechatArticle.Asset>
) {
  return blocks
    .map((block) => renderBlock(block, assets, false))
    .join('');
}

export function buildEditorImageHtml(
  asset: Api.WechatArticle.Asset,
  caption: string,
  align: 'left' | 'center' | 'right'
) {
  const src =
    asset.localUrl ||
    (asset.status === 'uploaded' && asset.wxUrl
      ? asset.wxUrl
      : mockImagePlaceholder(asset.filename));
  const captionHtml = caption.trim()
    ? `<p class="wx-caption">${formatMultiline(caption.trim())}</p>`
    : '';
  return `<section class="wx-image-block wx-align-${align}" data-asset-id="${escapeAttr(
    asset.id
  )}"><img src="${escapeAttr(src)}" alt="${escapeAttr(
    asset.filename
  )}" data-asset-id="${escapeAttr(asset.id)}">${captionHtml}</section>`;
}

const EDITOR_ALLOWED_TAGS = [
  'section',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'blockquote',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'strike',
  'del',
  'code',
  'pre',
  'a',
  'span',
  'br',
  'img',
  'font',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
];

const EDITOR_ALLOWED_ATTRS = [
  'class',
  'style',
  'src',
  'alt',
  'data-asset-id',
  'href',
  'title',
  'target',
  'rel',
  'colspan',
  'rowspan',
  'scope',
  'face',
  'size',
];

const EDITOR_STYLE_PROPERTIES = new Set([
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
  'text-decoration-line',
  'text-indent',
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

const EDITOR_UNSAFE_CSS_VALUE =
  /(url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|var\s*\()/i;

const FONT_TAG_SIZE_MAP: Record<string, string> = {
  '1': '12px',
  '2': '13px',
  '3': '16px',
  '4': '18px',
  '5': '24px',
  '6': '32px',
  '7': '48px',
};

export function normalizeRichEditorHtml(html: string) {
  const purified = DOMPurify.sanitize(html || '', {
    ALLOWED_TAGS: EDITOR_ALLOWED_TAGS,
    ALLOWED_ATTR: EDITOR_ALLOWED_ATTRS,
    ALLOW_DATA_ATTR: true,
    ADD_DATA_URI_TAGS: ['img'],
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
    ],
    FORBID_ATTR: ['id', 'onerror', 'onload', 'onclick'],
    KEEP_CONTENT: true,
  });
  const parsed = new DOMParser().parseFromString(
    `<body>${purified}</body>`,
    'text/html'
  );
  const body = parsed.body;

  body.querySelectorAll('b').forEach((node) => {
    replaceElementTag(parsed, node, 'strong');
  });
  body.querySelectorAll('i').forEach((node) => {
    replaceElementTag(parsed, node, 'em');
  });
  body.querySelectorAll('h1').forEach((node) => {
    replaceElementTag(parsed, node, 'h2');
  });
  body.querySelectorAll('h5, h6').forEach((node) => {
    replaceElementTag(parsed, node, 'h4');
  });
  body.querySelectorAll('div').forEach((node) => {
    replaceElementTag(parsed, node, 'p');
  });
  body.querySelectorAll('strike, del').forEach((node) => {
    replaceElementTag(parsed, node, 's');
  });

  body.querySelectorAll('font').forEach((node) => {
    const face = (node.getAttribute('face') || '').trim();
    const size = (node.getAttribute('size') || '').trim();
    const span = parsed.createElement('span');
    const existingStyle = sanitizeEditorStyle(
      node.getAttribute('style') || ''
    );
    const styles = existingStyle ? [existingStyle] : [];
    if (face) styles.push(`font-family: ${face}`);
    if (FONT_TAG_SIZE_MAP[size]) {
      styles.push(`font-size: ${FONT_TAG_SIZE_MAP[size]}`);
    }
    const finalStyle = sanitizeEditorStyle(styles.join('; '));
    if (finalStyle) span.setAttribute('style', finalStyle);
    while (node.firstChild) span.appendChild(node.firstChild);
    node.replaceWith(span);
  });

  body.querySelectorAll('p p').forEach((node) => {
    node.replaceWith(...Array.from(node.childNodes));
  });

  body.querySelectorAll('table').forEach((table) => {
    if (table.closest('section.wx-table-wrap')) return;
    const wrapper = parsed.createElement('section');
    wrapper.className = 'wx-table-wrap';
    table.parentNode?.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  });

  Array.from(body.querySelectorAll('*')).forEach((element) => {
    const tag = element.tagName.toLowerCase();
    const originalClass = element.getAttribute('class') || '';
    const assetId = element.getAttribute('data-asset-id') || '';
    const src = tag === 'img' ? element.getAttribute('src') || '' : '';
    const alt = tag === 'img' ? element.getAttribute('alt') || '' : '';
    const alignMatch = originalClass.match(/wx-align-(left|center|right)/);
    const isImageBlock = originalClass.includes('wx-image-block');
    const isDivider = originalClass.includes('wx-divider');
    const isCaption = originalClass.includes('wx-caption');
    const isTableWrap = originalClass.includes('wx-table-wrap');
    const safeStyle = sanitizeEditorStyle(
      element.getAttribute('style') || ''
    );
    const rawHref = tag === 'a' ? element.getAttribute('href') || '' : '';
    const href =
      tag === 'a'
        ? normalizeLinkHref(rawHref, { allowBareDomain: true })
        : '';
    const linkTitle =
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
      tag === 'th' &&
      ['row', 'col', 'rowgroup', 'colgroup'].includes(
        (element.getAttribute('scope') || '').toLowerCase()
      )
        ? (element.getAttribute('scope') || '').toLowerCase()
        : '';

    if (tag === 'a' && !href) {
      element.replaceWith(...Array.from(element.childNodes));
      return;
    }

    Array.from(element.attributes).forEach((attr) => {
      element.removeAttribute(attr.name);
    });

    if (
      safeStyle &&
      !isImageBlock &&
      !isDivider &&
      !(tag === 'img')
    ) {
      element.setAttribute('style', safeStyle);
    }

    let className = '';
    switch (tag) {
      case 'p':
        className = isCaption ? 'wx-caption' : 'wx-paragraph';
        break;
      case 'h2':
        className = 'wx-heading wx-heading-1';
        break;
      case 'h3':
        className = 'wx-heading wx-heading-2';
        break;
      case 'h4':
        className = 'wx-heading wx-heading-3';
        break;
      case 'blockquote':
        className = 'wx-quote';
        break;
      case 'ul':
      case 'ol':
        className = 'wx-list';
        break;
      case 'pre':
        className = 'wx-code-block';
        break;
      case 'code':
        className = element.closest('pre') ? '' : 'wx-inline-code';
        break;
      case 'a':
        className = 'wx-link';
        element.setAttribute('href', href);
        if (/^https?:\/\//i.test(href)) {
          element.setAttribute('target', '_blank');
          element.setAttribute('rel', 'noopener noreferrer');
        }
        if (linkTitle) element.setAttribute('title', linkTitle);
        break;
      case 'table':
        className = 'wx-table';
        break;
      case 'th':
      case 'td':
        if (colspan) element.setAttribute('colspan', colspan);
        if (rowspan) element.setAttribute('rowspan', rowspan);
        if (scope) element.setAttribute('scope', scope);
        break;
      case 'section':
        if (isImageBlock) {
          className = `wx-image-block wx-align-${
            alignMatch?.[1] || 'center'
          }`;
          if (assetId) element.setAttribute('data-asset-id', assetId);
        } else if (isDivider) {
          className = 'wx-divider';
        } else if (isTableWrap) {
          className = 'wx-table-wrap';
        }
        break;
      case 'img':
        element.setAttribute('src', src);
        element.setAttribute('alt', alt);
        if (assetId) element.setAttribute('data-asset-id', assetId);
        break;
      default:
        break;
    }
    if (className) {
      element.setAttribute('class', className);
    }
  });

  body.querySelectorAll('span').forEach((span) => {
    if (span.attributes.length === 0) {
      span.replaceWith(...Array.from(span.childNodes));
    }
  });

  const blockTags = new Set([
    'p',
    'h2',
    'h3',
    'h4',
    'blockquote',
    'ul',
    'ol',
    'pre',
    'section',
  ]);
  Array.from(body.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent?.trim()) {
        node.remove();
        return;
      }
      const paragraph = parsed.createElement('p');
      paragraph.className = 'wx-paragraph';
      node.replaceWith(paragraph);
      paragraph.appendChild(node);
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'img') {
      const section = parsed.createElement('section');
      section.className = 'wx-image-block wx-align-center';
      node.replaceWith(section);
      section.appendChild(node);
    } else if (
      !blockTags.has(tag) &&
      ['strong', 'em', 'u', 's', 'span', 'code', 'a', 'br'].includes(tag)
    ) {
      const paragraph = parsed.createElement('p');
      paragraph.className = 'wx-paragraph';
      node.replaceWith(paragraph);
      paragraph.appendChild(node);
    }
  });

  return body.innerHTML;
}

function sanitizeEditorStyle(raw: string) {
  if (!raw.trim()) return '';
  const probe = document.createElement('span');
  probe.setAttribute('style', raw);
  const safe: string[] = [];
  for (let index = 0; index < probe.style.length; index += 1) {
    const property = probe.style.item(index);
    if (!EDITOR_STYLE_PROPERTIES.has(property)) continue;
    const value = probe.style.getPropertyValue(property).trim();
    if (!value || /[\\<>]/.test(value) || EDITOR_UNSAFE_CSS_VALUE.test(value)) {
      continue;
    }
    if (
      property === 'display' &&
      !/^(block|inline|inline-block|flex|table|table-cell|none)$/i.test(value)
    ) {
      continue;
    }
    if (
      property === 'text-align' &&
      !/^(left|right|center|justify|start|end)$/i.test(value)
    ) {
      continue;
    }
    safe.push(`${property}: ${value}`);
  }
  return safe.join('; ');
}

function sanitizeTableSpan(raw: string | null) {
  if (!raw) return '';
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 50) return '';
  return String(value);
}

export function renderRichArticleHtml(
  title: string,
  editorHtml: string,
  options: { includeTitle?: boolean } = {}
) {
  const safeTitle = escapeHtml(title.trim() || '未命名文章');
  const titleHtml =
    options.includeTitle === false
      ? ''
      : `<section class="wx-title-block"><h1 class="wx-title">${safeTitle}</h1><section class="wx-title-mark"></section></section>`;
  return `<section class="wx-official-article">${titleHtml}${
    editorHtml || ''
  }</section>`;
}

/**
 * 暖纸随笔主题的网页式排版：
 * - 居中 Hero（眉题 + 标题）
 * - 按标题自动拆分为带统一左右留白与章节间距的 section
 * - 1px 分隔线独立成段
 * - 最后一个引用升级为居中金句
 * - 底部自动追加收尾线、页脚
 *
 * 编辑器本体仍保持扁平可编辑 HTML；该结构只用于预览和复制输出。
 */
export function renderStoryRichArticleHtml(
  title: string,
  editorHtml: string,
  options: { includeTitle?: boolean; footerText?: string } = {}
) {
  const doc = new DOMParser().parseFromString('<body></body>', 'text/html');
  const source = doc.createElement('template');
  source.innerHTML = editorHtml || '';

  const nodes: Node[] = [];
  source.content.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (!text) return;
      const paragraph = doc.createElement('p');
      paragraph.className = 'wx-paragraph';
      paragraph.textContent = text;
      nodes.push(paragraph);
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      nodes.push(node);
    }
  });

  const elements = nodes.filter(
    (node): node is HTMLElement => node.nodeType === Node.ELEMENT_NODE
  );
  const quotes = elements.filter(
    (element) => element.tagName === 'BLOCKQUOTE'
  );
  if (quotes.length >= 2) {
    quotes[quotes.length - 1].classList.add('wx-story-feature-quote');
  }

  const paragraphs = elements.filter(
    (element) =>
      element.tagName === 'P' &&
      !element.classList.contains('wx-caption')
  );
  const lastParagraph = paragraphs[paragraphs.length - 1];
  if (
    lastParagraph &&
    (lastParagraph.textContent || '').trim().length <= 90
  ) {
    lastParagraph.classList.add('wx-story-closing');
  }

  const page = doc.createElement('section');
  page.className = 'wx-official-article wx-story-page';

  if (options.includeTitle !== false) {
    const safeTitle = title.trim() || '未命名文章';

    const hero = doc.createElement('section');
    hero.className = 'wx-story-hero';

    const eyebrow = doc.createElement('p');
    eyebrow.className = 'wx-story-eyebrow';
    eyebrow.textContent = '阅读随笔';

    const heading = doc.createElement('h1');
    heading.className = 'wx-story-title';
    heading.textContent = safeTitle;

    hero.appendChild(eyebrow);
    hero.appendChild(heading);
    page.appendChild(hero);

    const heroRule = doc.createElement('section');
    heroRule.className = 'wx-story-hero-rule';
    const heroRuleLine = doc.createElement('section');
    heroRuleLine.className = 'wx-story-rule-line';
    heroRule.appendChild(heroRuleLine);
    page.appendChild(heroRule);
  }

  const createSection = (extraClass = '') => {
    const section = doc.createElement('section');
    section.className = extraClass
      ? `wx-story-section ${extraClass}`
      : 'wx-story-section';
    page.appendChild(section);
    return section;
  };

  let currentSection: HTMLElement | null = null;
  let sectionNumber = 0;

  nodes.forEach((node) => {
    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();
    const isHeading =
      tag === 'h2' ||
      tag === 'h3' ||
      tag === 'h4' ||
      element.classList.contains('wx-heading');
    const isDivider =
      tag === 'hr' || element.classList.contains('wx-divider');

    if (isDivider) {
      currentSection = null;
      const ruleSection = doc.createElement('section');
      ruleSection.className = 'wx-story-rule-wrap';
      if (tag === 'hr') {
        element.classList.add('wx-divider');
      }
      ruleSection.appendChild(element);
      page.appendChild(ruleSection);
      return;
    }

    if (element.classList.contains('wx-story-feature-quote')) {
      currentSection = createSection('wx-story-section--feature');
      currentSection.appendChild(element);
      currentSection = null;
      return;
    }

    if (isHeading) {
      currentSection = createSection();
      sectionNumber += 1;
      const label = doc.createElement('p');
      label.className = 'wx-story-section-label';
      label.textContent = `${String(sectionNumber).padStart(2, '0')} ·`;
      currentSection.appendChild(label);
      currentSection.appendChild(element);
      return;
    }

    if (!currentSection) {
      currentSection = createSection('wx-story-section--intro');
    }
    currentSection.appendChild(element);
  });

  page.querySelectorAll('.wx-story-section').forEach((section) => {
    const last = section.lastElementChild;
    if (last) last.classList.add('wx-story-last');
  });

  const footer = doc.createElement('section');
  footer.className = 'wx-story-footer';
  const footerRule = doc.createElement('section');
  footerRule.className = 'wx-story-footer-rule';
  const footerText = doc.createElement('p');
  footerText.textContent =
    options.footerText?.trim() || '— 感谢阅读 —';
  footer.appendChild(footerRule);
  footer.appendChild(footerText);
  page.appendChild(footer);

  doc.body.appendChild(page);
  return doc.body.innerHTML;
}

export function prepareRichEditorHtmlForCopy(
  editorHtml: string,
  assets: Record<string, Api.WechatArticle.Asset>
) {
  const parsed = new DOMParser().parseFromString(
    `<body>${editorHtml || ''}</body>`,
    'text/html'
  );
  const body = parsed.body;
  const images = Array.from(body.querySelectorAll('img'));
  images.forEach((image) => {
    const wrapper = image.closest('[data-asset-id]');
    const assetId =
      image.getAttribute('data-asset-id') ||
      wrapper?.getAttribute('data-asset-id') ||
      '';
    const asset = assetId ? assets[assetId] : undefined;
    if (
      !asset ||
      (asset.status !== 'uploaded' && asset.status !== 'mock') ||
      !isWechatCdnUrl(asset.wxUrl)
    ) {
      throw new Error(
        '正文图片素材不可用或不是微信素材 CDN，请重新选择图片'
      );
    }
    let section = image.closest('section.wx-image-block');
    if (!section) {
      section = parsed.createElement('section');
      section.className = 'wx-image-block wx-align-center';
      image.replaceWith(section);
      section.appendChild(image);
    } else if (!/wx-align-(left|center|right)/.test(section.className)) {
      section.classList.add('wx-align-center');
    }
    image.setAttribute('src', asset.wxUrl || '');
    image.setAttribute('alt', asset.filename);
  });
  body.querySelectorAll('[data-asset-id]').forEach((element) => {
    element.removeAttribute('data-asset-id');
  });
  return body.innerHTML;
}

export function richArticlePlainText(
  title: string,
  editorHtml: string,
  options: { includeTitle?: boolean } = {}
) {
  const parsed = new DOMParser().parseFromString(
    `<body>${editorHtml || ''}</body>`,
    'text/html'
  );
  const parts: string[] = [];
  const blockTags = new Set([
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'blockquote',
    'ul',
    'ol',
    'li',
    'pre',
    'table',
    'tr',
    'section',
  ]);

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push((node.textContent || '').replace(/\u00a0/g, ' '));
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') {
      parts.push('\n');
      return;
    }
    if (tag === 'img') {
      parts.push(`[图片] ${node.getAttribute('alt') || '文章图片'}`);
      return;
    }
    if (node.classList.contains('wx-divider')) {
      parts.push('\n---\n');
      return;
    }
    if (tag === 'tr') {
      parts.push('\n');
      return;
    }
    if (tag === 'td' || tag === 'th') {
      const previous = node.previousElementSibling;
      if (
        previous &&
        (previous.tagName === 'TD' || previous.tagName === 'TH')
      ) {
        parts.push('\t');
      }
    }
    const isBlock = blockTags.has(tag);
    if (isBlock) parts.push('\n');
    if (tag === 'li') parts.push('- ');
    node.childNodes.forEach(walk);
    if (isBlock) parts.push('\n');
  };
  walk(parsed.body);
  const bodyText = parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const outputParts =
    options.includeTitle === false
      ? [bodyText]
      : [title.trim() || '未命名文章', bodyText];
  return outputParts.filter(Boolean).join('\n\n');
}

export function mockImagePlaceholder(filename: string) {
  const label = escapeXml(
    (filename || '文章图片').replace(/\s+/g, ' ').slice(0, 28)
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" rx="18" fill="#eef2f0"/><rect x="26" y="26" width="588" height="308" rx="12" fill="none" stroke="#9ab3aa" stroke-width="2" stroke-dasharray="10 8"/><circle cx="108" cy="126" r="34" fill="#cbd8d3"/><path d="M64 250l94-90 72 66 54-42 118 106H64z" fill="#b8c9c3"/><rect x="128" y="190" width="384" height="28" rx="8" fill="#dce6e2"/><rect x="168" y="234" width="304" height="20" rx="8" fill="#e5ece9"/><text x="320" y="322" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15" fill="#667b73">模拟素材 · 粘贴到公众号前请替换 · ${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function renderBlock(
  block: Api.WechatArticle.Block,
  assets: Record<string, Api.WechatArticle.Asset>,
  forCopy: boolean
) {
  switch (block.type) {
    case 'heading': {
      const tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4';
      return `<${tag} class="wx-heading wx-heading-${block.level}">${formatMultiline(
        block.text
      )}</${tag}>`;
    }
    case 'paragraph':
      return `<p class="wx-paragraph">${formatMultiline(block.text)}</p>`;
    case 'quote':
      return `<blockquote class="wx-quote">${formatMultiline(
        block.text
      )}</blockquote>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = block.items
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => `<li>${formatMultiline(item)}</li>`)
        .join('');
      if (!items) return '';
      return `<${tag} class="wx-list">${items}</${tag}>`;
    }
    case 'image':
      return renderImageBlock(block, assets, forCopy);
    case 'divider':
      return '<section class="wx-divider"></section>';
    default:
      return '';
  }
}

function renderImageBlock(
  block: Extract<Api.WechatArticle.Block, { type: 'image' }>,
  assets: Record<string, Api.WechatArticle.Asset>,
  forCopy: boolean
) {
  const align = block.align || 'center';
  const asset = assets[block.assetId];
  let src = '';

  if (forCopy) {
    if (
      !asset ||
      (asset.status !== 'uploaded' && asset.status !== 'mock') ||
      !asset.wxUrl
    ) {
      throw new Error('图片素材尚未上传或选择，无法生成复制内容');
    }
    src = asset.wxUrl;
  } else if (asset) {
    if (asset.localUrl) {
      src = asset.localUrl;
    } else if (asset.status === 'uploaded' && asset.wxUrl) {
      src = asset.wxUrl;
    } else {
      src = mockImagePlaceholder(asset.filename);
    }
  } else {
    src = mockImagePlaceholder('尚未选择图片素材');
  }

  const alt = asset?.filename || '文章图片';
  const caption = block.caption?.trim();
  const captionHtml = caption
    ? `<p class="wx-caption">${formatMultiline(caption)}</p>`
    : '';
  return `<section class="wx-image-block wx-align-${align}" data-asset-id="${escapeAttr(
    block.assetId
  )}"><img src="${escapeAttr(src)}" alt="${escapeAttr(
    alt
  )}" data-asset-id="${escapeAttr(block.assetId)}">${captionHtml}</section>`;
}

function replaceElementTag(
  doc: Document,
  element: Element,
  tag: string
) {
  const replacement = doc.createElement(tag);
  Array.from(element.attributes).forEach((attr) => {
    replacement.setAttribute(attr.name, attr.value);
  });
  while (element.firstChild) {
    replacement.appendChild(element.firstChild);
  }
  element.replaceWith(replacement);
  return replacement;
}

function isWechatCdnUrl(raw?: string) {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      url.hostname.toLowerCase() === 'mmbiz.qpic.cn' &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

function formatMultiline(text: string) {
  return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value: string) {
  return escapeHtml(value);
}

function escapeXml(value: string) {
  return escapeHtml(value);
}
