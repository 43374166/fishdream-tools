import { request } from '@/utils/request';

export const assistMarkdown = (data: Api.MarkdownAI.AssistRequest) =>
  request<Api.MarkdownAI.AssistResponse>({
    url: '/ai/markdown/assist',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });
