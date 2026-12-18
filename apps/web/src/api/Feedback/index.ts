import { request } from '@/utils/request';

export const submitFeedback = (data: Api.Feedback.SubmitPayload) =>
  request<Api.Feedback.SubmitResult>({
    url: '/feedback/submit',
    method: 'post',
    data,
    headers: {
      repeatSubmit: false,
    },
  });
