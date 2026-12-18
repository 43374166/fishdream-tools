declare namespace Api {
  namespace WechatArticle {
    type ThemeId =
      | 'minimal'
      | 'editorial'
      | 'warm'
      | 'ocean'
      | 'forest'
      | 'ink'
      | 'sunset'
      | 'rose'
      | 'latte'
      | 'midnight'
      | 'gold'
      | 'cyber'
      | 'newspaper'
      | 'gradient';
    type Tone = 'professional' | 'friendly' | 'story' | 'concise';
    type BlockType =
      | 'heading'
      | 'paragraph'
      | 'quote'
      | 'list'
      | 'image'
      | 'divider';
    type AssetStatus = 'uploading' | 'uploaded' | 'failed' | 'mock';

    interface HeadingBlock {
      id: string;
      type: 'heading';
      level: 1 | 2 | 3;
      text: string;
    }

    interface ParagraphBlock {
      id: string;
      type: 'paragraph';
      text: string;
    }

    interface QuoteBlock {
      id: string;
      type: 'quote';
      text: string;
    }

    interface ListBlock {
      id: string;
      type: 'list';
      ordered: boolean;
      items: string[];
    }

    interface ImageBlock {
      id: string;
      type: 'image';
      assetId: string;
      caption?: string;
      align?: 'left' | 'center' | 'right';
    }

    interface DividerBlock {
      id: string;
      type: 'divider';
    }

    type Block =
      | HeadingBlock
      | ParagraphBlock
      | QuoteBlock
      | ListBlock
      | ImageBlock
      | DividerBlock;

    interface Asset {
      id: string;
      filename: string;
      localUrl?: string;
      wxUrl?: string;
      width?: number;
      height?: number;
      status: AssetStatus;
      createdAt?: string;
    }

    interface ArticleDoc {
      title: string;
      blocks: Block[];
      assets: Record<string, Asset>;
      theme: ThemeId;
    }

    interface GenerateRequest {
      topic: string;
      outline?: string;
      tone?: Tone;
      theme?: ThemeId;
    }

    interface Usage {
      promptTokens?: number;
      completionTokens?: number;
      model?: string;
    }

    interface GenerateResponse {
      title: string;
      blocks: Block[];
      assets?: Record<string, Asset>;
      theme: ThemeId;
      usage?: Usage;
      generationId?: string;
      cached?: boolean;
      mock?: boolean;
      notice?: string;
    }

    interface AssetItem {
      assetId: string;
      filename: string;
      wxUrl: string;
      width: number;
      height: number;
      status: 'uploaded' | 'mock';
      createdAt?: string;
    }

    interface AssetListResponse {
      assets: AssetItem[];
    }

    interface SanitizeHTMLRequest {
      html: string;
    }

    interface SanitizeHTMLResponse {
      html: string;
    }

    interface DraftPayload {
      title: string;
      html: string;
      theme: ThemeId;
      themeConfig?: string;
      topic: string;
      outline: string;
      tone: Tone;
    }

    interface DraftSummary {
      draftId: string;
      title: string;
      theme: ThemeId;
      themeConfig?: string;
      topic: string;
      tone: Tone;
      wordCount: number;
      createdAt: string;
      updatedAt: string;
    }

    interface DraftDetail extends DraftSummary {
      html: string;
      outline: string;
    }

    interface DraftListResponse {
      drafts: DraftSummary[];
    }

    interface GenerationSummary {
      generationId: string;
      title: string;
      topic: string;
      tone: Tone;
      theme: ThemeId;
      model: string;
      mock: boolean;
      cached: boolean;
      wordCount: number;
      createdAt: string;
    }

    interface GenerationDetail extends GenerationSummary {
      outline: string;
      blocks: Block[];
    }

    interface GenerationListResponse {
      generations: GenerationSummary[];
    }
  }
}
