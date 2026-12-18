import { nanoid } from 'nanoid';

export const ARTICLE_THEME_IDS: Api.WechatArticle.ThemeId[] = [
  'minimal',
  'editorial',
  'warm',
  'ocean',
  'forest',
  'ink',
  'sunset',
  'rose',
  'latte',
  'midnight',
  'gold',
  'cyber',
  'newspaper',
  'gradient',
];

export const ARTICLE_TONES: Array<{
  value: Api.WechatArticle.Tone;
  label: string;
}> = [
  { value: 'friendly', label: '亲切自然' },
  { value: 'professional', label: '专业克制' },
  { value: 'story', label: '故事叙事' },
  { value: 'concise', label: '简洁高效' },
];

export const MOCK_ASSET_WARNING =
  '当前为模拟上传，粘贴到公众号前需手动替换图片';

export function isArticleTheme(
  value: unknown
): value is Api.WechatArticle.ThemeId {
  return (
    typeof value === 'string' &&
    ARTICLE_THEME_IDS.includes(value as Api.WechatArticle.ThemeId)
  );
}

export function isAllowedWechatImageUrl(raw?: string) {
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

export function emptyArticleDoc(
  theme: Api.WechatArticle.ThemeId = 'minimal'
): Api.WechatArticle.ArticleDoc {
  return {
    title: '',
    blocks: [],
    assets: {},
    theme,
  };
}

export interface RichArticleDoc {
  title: string;
  html: string;
  assets: Record<string, Api.WechatArticle.Asset>;
  theme: Api.WechatArticle.ThemeId;
  themeConfig: string;
}

export function emptyRichArticleDoc(
  theme: Api.WechatArticle.ThemeId = 'minimal'
): RichArticleDoc {
  return {
    title: '',
    html: '',
    assets: {},
    theme,
    themeConfig: '',
  };
}

export function createArticleBlock(
  type: Api.WechatArticle.BlockType,
  assetId = ''
): Api.WechatArticle.Block {
  const id = `blk_${nanoid(10)}`;
  switch (type) {
    case 'heading':
      return { id, type: 'heading', level: 2, text: '新的小标题' };
    case 'paragraph':
      return { id, type: 'paragraph', text: '在这里填写正文内容。' };
    case 'quote':
      return { id, type: 'quote', text: '在这里填写引用或重点金句。' };
    case 'list':
      return {
        id,
        type: 'list',
        ordered: true,
        items: ['要点一', '要点二'],
      };
    case 'image':
      return {
        id,
        type: 'image',
        assetId,
        caption: '',
        align: 'center',
      };
    default:
      return { id, type: 'divider' };
  }
}

export function normalizeGeneratedArticle(
  input: unknown
): Api.WechatArticle.GenerateResponse {
  if (!isRecord(input)) {
    throw new Error('AI 返回的数据格式不正确，请重试');
  }
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) {
    throw new Error('AI 返回的文章缺少标题，请重试');
  }
  if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
    throw new Error('AI 返回的文章缺少正文内容，请重试');
  }
  if (!isArticleTheme(input.theme)) {
    throw new Error('AI 返回的主题模板无效，请重试');
  }

  const seenIds = new Set<string>();
  const blocks: Api.WechatArticle.Block[] = [];
  input.blocks.forEach((raw, index) => {
    const block = normalizeBlock(raw, index, seenIds);
    if (block) blocks.push(block);
  });
  if (blocks.length === 0) {
    throw new Error('AI 返回的文章没有可用的正文块，请重试');
  }

  const usage = isRecord(input.usage)
    ? {
        promptTokens: numberOrZero(input.usage.promptTokens),
        completionTokens: numberOrZero(input.usage.completionTokens),
        model:
          typeof input.usage.model === 'string'
            ? input.usage.model
            : '',
      }
    : undefined;

  return {
    title,
    blocks,
    assets: {},
    theme: input.theme,
    usage,
    cached: input.cached === true,
    mock: input.mock === true,
    notice: typeof input.notice === 'string' ? input.notice : undefined,
  };
}

export interface CopyValidationResult {
  errors: string[];
  warnings: string[];
  hasMockAsset: boolean;
}

export function validateArticleForCopy(
  doc: Api.WechatArticle.ArticleDoc
): CopyValidationResult {
  const errors: string[] = [];
  const warnings = new Set<string>();
  let hasMockAsset = false;

  if (!doc.title.trim()) {
    errors.push('请先填写文章标题');
  }
  if (doc.blocks.length === 0) {
    errors.push('请至少添加一个正文内容块');
  }

  doc.blocks.forEach((block, index) => {
    const position = `第 ${index + 1} 个内容块`;
    switch (block.type) {
      case 'heading':
      case 'paragraph':
      case 'quote':
        if (!block.text.trim()) {
          errors.push(`${position}的内容不能为空`);
        }
        break;
      case 'list':
        if (
          !Array.isArray(block.items) ||
          block.items.filter((item) => item.trim()).length === 0
        ) {
          errors.push(`${position}的列表至少需要一条内容`);
        }
        break;
      case 'image': {
        const asset = doc.assets[block.assetId];
        if (!asset) {
          errors.push(`${position}引用的图片素材不存在，请重新选择`);
          break;
        }
        if (asset.status === 'uploading') {
          errors.push(`${position}的图片仍在上传，请稍后再复制`);
          break;
        }
        if (asset.status === 'failed') {
          errors.push(`${position}的图片上传失败，请更换素材`);
          break;
        }
        if (!isAllowedWechatImageUrl(asset.wxUrl)) {
          errors.push(
            `${position}的图片地址不是微信素材 CDN（mmbiz.qpic.cn）`
          );
          break;
        }
        if (asset.status === 'mock') {
          hasMockAsset = true;
          warnings.add(MOCK_ASSET_WARNING);
        }
        break;
      }
      default:
        break;
    }
  });

  return {
    errors,
    warnings: Array.from(warnings),
    hasMockAsset,
  };
}

export function validateRichArticleForCopy(
  doc: RichArticleDoc
): CopyValidationResult {
  const errors: string[] = [];
  const warnings = new Set<string>();
  let hasMockAsset = false;

  const parsed = new DOMParser().parseFromString(
    `<body>${doc.html || ''}</body>`,
    'text/html'
  );
  const body = parsed.body;
  const hasText = (body.textContent || '')
    .replace(/\u00a0/g, ' ')
    .trim().length > 0;
  const images = Array.from(body.querySelectorAll('img'));
  if (!hasText && images.length === 0) {
    errors.push('请先输入正文内容或插入图片');
  }

  const imageBlocks = Array.from(
    body.querySelectorAll('section.wx-image-block')
  );
  imageBlocks.forEach((block, index) => {
    if (!block.querySelector('img')) {
      errors.push(`第 ${index + 1} 个图片区域缺少图片`);
    }
  });

  images.forEach((image, index) => {
    const wrapper = image.closest('[data-asset-id]');
    const assetId =
      image.getAttribute('data-asset-id') ||
      wrapper?.getAttribute('data-asset-id') ||
      '';
    const asset = assetId ? doc.assets[assetId] : undefined;
    if (!asset) {
      errors.push(
        `第 ${index + 1} 张图片缺少素材信息，请删除后通过“插入图片”重新添加`
      );
      return;
    }
    if (asset.status === 'uploading') {
      errors.push(`第 ${index + 1} 张图片仍在上传，请稍后再复制`);
      return;
    }
    if (asset.status === 'failed') {
      errors.push(`第 ${index + 1} 张图片上传失败，请更换素材`);
      return;
    }
    if (!isAllowedWechatImageUrl(asset.wxUrl)) {
      errors.push(
        `第 ${index + 1} 张图片地址不是微信素材 CDN（mmbiz.qpic.cn）`
      );
      return;
    }
    if (asset.status === 'mock') {
      hasMockAsset = true;
      warnings.add(MOCK_ASSET_WARNING);
    }
  });

  return {
    errors,
    warnings: Array.from(warnings),
    hasMockAsset,
  };
}

function normalizeBlock(
  raw: unknown,
  index: number,
  seenIds: Set<string>
): Api.WechatArticle.Block | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') {
    throw new Error(`AI 返回的第 ${index + 1} 个内容块格式不正确`);
  }
  const id = uniqueBlockId(raw.id, index, seenIds);
  const type = raw.type.trim().toLowerCase();

  switch (type) {
    case 'heading': {
      const level = Number(raw.level);
      const text = stringValue(raw.text);
      if (![1, 2, 3].includes(level) || !text) {
        throw new Error(`AI 返回的第 ${index + 1} 个标题格式不正确`);
      }
      return {
        id,
        type: 'heading',
        level: level as 1 | 2 | 3,
        text,
      };
    }
    case 'paragraph': {
      const text = stringValue(raw.text);
      if (!text) {
        throw new Error(`AI 返回的第 ${index + 1} 个段落为空`);
      }
      return { id, type: 'paragraph', text };
    }
    case 'quote': {
      const text = stringValue(raw.text);
      if (!text) {
        throw new Error(`AI 返回的第 ${index + 1} 个引用为空`);
      }
      return { id, type: 'quote', text };
    }
    case 'list': {
      if (!Array.isArray(raw.items)) {
        throw new Error(`AI 返回的第 ${index + 1} 个列表格式不正确`);
      }
      const items = raw.items
        .map((item) => stringValue(item))
        .filter(Boolean);
      if (items.length === 0) {
        throw new Error(`AI 返回的第 ${index + 1} 个列表为空`);
      }
      return {
        id,
        type: 'list',
        ordered: raw.ordered === true,
        items,
      };
    }
    case 'image': {
      const assetId = stringValue(raw.assetId);
      if (!assetId) {
        throw new Error(`AI 返回的第 ${index + 1} 个图片块缺少素材编号`);
      }
      const align =
        raw.align === 'left' || raw.align === 'right'
          ? raw.align
          : 'center';
      return {
        id,
        type: 'image',
        assetId,
        caption: stringValue(raw.caption),
        align,
      };
    }
    case 'divider':
      return { id, type: 'divider' };
    default:
      throw new Error(
        `AI 返回的第 ${index + 1} 个内容块类型不受支持：${type}`
      );
  }
}

function uniqueBlockId(
  raw: unknown,
  index: number,
  seen: Set<string>
) {
  let id = stringValue(raw);
  if (!id || seen.has(id)) {
    id = `ai_${index + 1}_${nanoid(8)}`;
  }
  while (seen.has(id)) {
    id = `ai_${nanoid(10)}`;
  }
  seen.add(id);
  return id;
}

function stringValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function numberOrZero(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
