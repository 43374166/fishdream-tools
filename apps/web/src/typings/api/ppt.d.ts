declare namespace Api {
  namespace PPT {
    type ThemeId =
      | 'business_blue'
      | 'minimal'
      | 'tech'
      | 'warm'
      | 'dark'
      | 'fresh'
      | 'ocean'
      | 'sunset'
      | 'violet'
      | 'editorial';

    type SlideType =
      | 'cover'
      | 'agenda'
      | 'section'
      | 'content'
      | 'cards'
      | 'metrics'
      | 'timeline'
      | 'quote'
      | 'closing';

    interface SlideItem {
      title: string;
      description: string;
      value: string;
    }

    interface Slide {
      id: string;
      type: SlideType;
      title: string;
      subtitle: string;
      bullets: string[];
      items: SlideItem[];
      speakerNotes: string;
    }

    interface Deck {
      title: string;
      subtitle: string;
      theme: ThemeId;
      summary: string;
      keywords: string[];
      slides: Slide[];
    }

    interface ExtractRequest {
      fileId: number;
      extractedText?: string;
    }

    interface ExtractResponse {
      text: string;
      title: string;
      format: string;
      pages: number;
      charCount: number;
      warnings: string[];
      cached?: boolean;
    }

    interface GenerateRequest {
      title?: string;
      topic?: string;
      audience?: string;
      slideCount?: number;
      style: ThemeId;
      language?: string;
      requirements?: string;
      sourceText?: string;
      sourceName?: string;
    }

    interface GenerateResponse {
      deck: Deck;
      usage: {
        promptTokens: number;
        completionTokens: number;
        model: string;
      };
      cached?: boolean;
    }
  }
}
