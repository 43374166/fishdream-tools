declare namespace Api {
  namespace MarkdownAI {
    type Mode =
      | 'generate'
      | 'polish'
      | 'expand'
      | 'shorten'
      | 'structure'
      | 'custom';

    type Target = 'image' | 'document';

    interface AssistRequest {
      mode: Mode;
      prompt: string;
      content: string;
      target: Target;
    }

    interface AssistResponse {
      title: string;
      markdown: string;
      summary: string;
      suggestions: string[];
      usage: {
        promptTokens: number;
        completionTokens: number;
        model: string;
      };
      cached?: boolean;
    }
  }
}
