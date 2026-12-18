export type EditorAlignment = 'left' | 'center' | 'right' | 'justify';

export type EditorBlockKind =
  | 'p'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'blockquote'
  | 'pre'
  | 'other';

export interface EditorToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  inlineCode: boolean;
  codeBlock: boolean;
  link: boolean;
  block: EditorBlockKind;
  align: EditorAlignment;
  fontFamily: string;
  fontSize: string;
  color: string;
  backgroundColor: string;
}

export const DEFAULT_EDITOR_TOOLBAR_STATE: EditorToolbarState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  inlineCode: false,
  codeBlock: false,
  link: false,
  block: 'p',
  align: 'left',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  color: '#27303f',
  backgroundColor: 'transparent',
};

export const FONT_FAMILY_OPTIONS = [
  {
    value: 'inherit',
    label: '主题字体',
    css: 'inherit',
  },
  {
    value: 'sans',
    label: '现代黑体',
    css: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  },
  {
    value: 'serif',
    label: '典雅宋体',
    css: '"Noto Serif SC", "Songti SC", "STSong", SimSun, serif',
  },
  {
    value: 'kai',
    label: '手写楷体',
    css: '"Kaiti SC", STKaiti, KaiTi, serif',
  },
  {
    value: 'fangsong',
    label: '公文仿宋',
    css: 'FangSong, STFangsong, "FangSong_GB2312", serif',
  },
  {
    value: 'mono',
    label: '等宽代码',
    css: '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
  },
] as const;

export const FONT_SIZE_OPTIONS = [
  { value: 'inherit', label: '默认' },
  { value: '12', label: '12' },
  { value: '13', label: '13' },
  { value: '14', label: '14' },
  { value: '15', label: '15' },
  { value: '16', label: '16' },
  { value: '17', label: '17' },
  { value: '18', label: '18' },
  { value: '20', label: '20' },
  { value: '22', label: '22' },
  { value: '24', label: '24' },
  { value: '28', label: '28' },
  { value: '32', label: '32' },
  { value: '36', label: '36' },
  { value: '40', label: '40' },
  { value: '48', label: '48' },
] as const;

export const TEXT_COLOR_PRESETS = [
  { value: '#111827', label: '墨黑' },
  { value: '#475569', label: '深灰' },
  { value: '#0f766e', label: '松石绿' },
  { value: '#2563eb', label: '靛蓝' },
  { value: '#7c3aed', label: '紫罗兰' },
  { value: '#be123c', label: '玫红' },
  { value: '#c2410c', label: '暖橘' },
  { value: '#15803d', label: '森林绿' },
] as const;

export const HIGHLIGHT_COLOR_PRESETS = [
  { value: '#fff3bf', label: '暖黄' },
  { value: '#dcfce7', label: '浅绿' },
  { value: '#dbeafe', label: '浅蓝' },
  { value: '#fce7f3', label: '浅粉' },
  { value: '#ffedd5', label: '浅橘' },
  { value: '#ede9fe', label: '浅紫' },
  { value: '#e2e8f0', label: '雾灰' },
  { value: '#fee2e2', label: '浅红' },
] as const;

const EDITOR_BLOCK_SELECTOR = [
  'p',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'li',
  'pre',
  'td',
  'th',
  'section.wx-image-block',
  'section.wx-divider',
  'section.wx-table-wrap',
].join(',');

export function findClosestEditorBlock(
  editor: HTMLElement,
  node: Node | null
): HTMLElement | null {
  if (!node) return null;
  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  const block = element?.closest(EDITOR_BLOCK_SELECTOR);
  return block instanceof HTMLElement && editor.contains(block)
    ? block
    : null;
}

export function getTopLevelEditorBlock(
  editor: HTMLElement,
  node: Node
): HTMLElement | null {
  let element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;
  if (!element || !editor.contains(element)) return null;
  while (element.parentElement && element.parentElement !== editor) {
    element = element.parentElement;
  }
  return element.parentElement === editor ? element : null;
}

export function fontFamilyCss(value: string) {
  return (
    FONT_FAMILY_OPTIONS.find((option) => option.value === value)?.css ||
    'inherit'
  );
}

export function normalizeLinkHref(
  raw: string,
  options: { allowBareDomain?: boolean } = {}
) {
  const value = raw.trim();
  if (!value) return '';
  if (/^(?:javascript|data|vbscript|file):/i.test(value)) return '';

  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      return parsed.hostname ? value : '';
    } catch {
      return '';
    }
  }

  if (/^(?:mailto|tel):/i.test(value)) {
    const body = value.slice(value.indexOf(':') + 1).trim();
    if (!body || /\s/.test(body)) return '';
    return value;
  }

  if (options.allowBareDomain) {
    if (
      /^www\./i.test(value) ||
      /^[\w-]+(?:\.[\w-]+)+(?:[/:?#].*)?$/i.test(value)
    ) {
      try {
        const parsed = new URL(`https://${value}`);
        return parsed.hostname.includes('.') ? `https://${value}` : '';
      } catch {
        return '';
      }
    }
  }

  return '';
}

export function escapeEditorText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEditorTableHtml(
  rows: number,
  columns: number,
  withHeader: boolean
) {
  const safeRows = clampInteger(rows, 1, 20);
  const safeColumns = clampInteger(columns, 1, 10);
  const bodyRows = withHeader ? Math.max(1, safeRows - 1) : safeRows;
  const parts = [
    '<section class="wx-table-wrap"><table class="wx-table">',
  ];

  if (withHeader) {
    parts.push('<thead><tr>');
    for (let column = 0; column < safeColumns; column += 1) {
      const focus = column === 0 ? ' data-wx-focus="true"' : '';
      parts.push(
        `<th scope="col"${focus}>列 ${column + 1}</th>`
      );
    }
    parts.push('</tr></thead>');
  }

  parts.push('<tbody>');
  for (let row = 0; row < bodyRows; row += 1) {
    parts.push('<tr>');
    for (let column = 0; column < safeColumns; column += 1) {
      const focus =
        !withHeader && row === 0 && column === 0
          ? ' data-wx-focus="true"'
          : '';
      parts.push(`<td${focus}><br></td>`);
    }
    parts.push('</tr>');
  }
  parts.push('</tbody></table></section>');
  return parts.join('');
}

export function readEditorToolbarState(
  editor: HTMLElement
): EditorToolbarState {
  const selection = window.getSelection();
  if (
    !selection ||
    selection.rangeCount === 0 ||
    !selection.anchorNode ||
    !editor.contains(selection.anchorNode)
  ) {
    return { ...DEFAULT_EDITOR_TOOLBAR_STATE };
  }

  const anchorElement =
    selection.anchorNode.nodeType === Node.ELEMENT_NODE
      ? (selection.anchorNode as Element)
      : selection.anchorNode.parentElement;
  const block = findClosestEditorBlock(editor, selection.anchorNode);
  const blockTag = block?.tagName.toLowerCase() || 'p';
  const pre = anchorElement?.closest('pre');
  const code = anchorElement?.closest('code');
  const link = anchorElement?.closest('a[href]');
  const blockMap: Record<string, EditorBlockKind> = {
    p: 'p',
    h2: 'h2',
    h3: 'h3',
    h4: 'h4',
    blockquote: 'blockquote',
    pre: 'pre',
  };

  const alignment = block
    ? normalizeComputedAlignment(getComputedStyle(block).textAlign)
    : 'left';
  const familyOption = findInlineFontFamily(editor, selection.anchorNode);
  const sizeOption = findInlineFontSize(editor, selection.anchorNode);
  const inlineColor = findInlineStyleValue(
    editor,
    selection.anchorNode,
    'color'
  );
  const computedColor =
    anchorElement && anchorElement instanceof HTMLElement
      ? getComputedStyle(anchorElement).color
      : '';
  const background = findInlineStyleValue(
    editor,
    selection.anchorNode,
    'backgroundColor'
  );

  return {
    bold:
      commandState('bold') || Boolean(anchorElement?.closest('strong, b')),
    italic:
      commandState('italic') || Boolean(anchorElement?.closest('em, i')),
    underline:
      commandState('underline') || Boolean(anchorElement?.closest('u')),
    strike:
      commandState('strikeThrough') ||
      Boolean(anchorElement?.closest('s, strike, del')),
    inlineCode: Boolean(code && !pre),
    codeBlock: Boolean(pre),
    link: Boolean(link),
    block: blockMap[blockTag] || 'other',
    align: alignment,
    fontFamily: familyOption,
    fontSize: sizeOption,
    color: inlineColor || computedColor || DEFAULT_EDITOR_TOOLBAR_STATE.color,
    backgroundColor:
      background || DEFAULT_EDITOR_TOOLBAR_STATE.backgroundColor,
  };
}

export function editorToolbarStatesEqual(
  left: EditorToolbarState,
  right: EditorToolbarState
) {
  return (
    left.bold === right.bold &&
    left.italic === right.italic &&
    left.underline === right.underline &&
    left.strike === right.strike &&
    left.inlineCode === right.inlineCode &&
    left.codeBlock === right.codeBlock &&
    left.link === right.link &&
    left.block === right.block &&
    left.align === right.align &&
    left.fontFamily === right.fontFamily &&
    left.fontSize === right.fontSize &&
    left.color === right.color &&
    left.backgroundColor === right.backgroundColor
  );
}

function commandState(command: string) {
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
}

function normalizeComputedAlignment(value: string): EditorAlignment {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'center') return 'center';
  if (normalized === 'right' || normalized === 'end') return 'right';
  if (normalized === 'justify') return 'justify';
  return 'left';
}

function findInlineStyleValue(
  editor: HTMLElement,
  node: Node,
  property: 'color' | 'backgroundColor' | 'fontFamily' | 'fontSize'
) {
  let element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;
  while (element && editor.contains(element)) {
    const value = element.style[property];
    if (
      value &&
      value !== 'inherit' &&
      value !== 'initial' &&
      value !== 'transparent'
    ) {
      return value;
    }
    element = element.parentElement;
  }
  return '';
}

function findInlineFontFamily(editor: HTMLElement, node: Node) {
  const value = findInlineStyleValue(editor, node, 'fontFamily');
  if (!value) return 'inherit';
  const normalized = value.replace(/["']/g, '').toLowerCase();
  if (normalized.includes('monospace') || normalized.includes('consolas')) {
    return 'mono';
  }
  if (normalized.includes('kaiti')) return 'kai';
  if (normalized.includes('fangsong')) return 'fangsong';
  if (
    normalized.includes('serif') &&
    !normalized.includes('sans-serif')
  ) {
    return 'serif';
  }
  return 'sans';
}

function findInlineFontSize(editor: HTMLElement, node: Node) {
  const value = findInlineStyleValue(editor, node, 'fontSize');
  if (!value) return 'inherit';
  const matched = FONT_SIZE_OPTIONS.find(
    (option) => option.value === value.replace(/px$/i, '')
  );
  return matched?.value || 'inherit';
}

function clampInteger(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
