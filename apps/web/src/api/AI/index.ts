import { request } from '@/utils/request';

export const analyzeContract = (data: Api.AI.ContractAnalyzeRequest) =>
  request<Api.AI.ContractAnalyzeResponse>({
    url: '/ai/contracts/analyze',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const analyzeContractText = (data: Api.AI.ContractTextAnalyzeRequest) =>
  request<Api.AI.ContractAnalyzeResponse>({
    url: '/ai/contracts/analyze-text',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const fetchAITasks = (params: {
  pageNum: number;
  pageSize: number;
  taskType?: string;
  status?: string;
  keyword?: string;
}) =>
  request<{ rows: Api.AI.TaskItem[]; total: number }>({
    url: '/ai/tasks',
    method: 'get',
    params,
  });

export const fetchAITaskDetail = (id: number | string) =>
  request<Api.AI.TaskDetail>({
    url: `/ai/tasks/${id}`,
    method: 'get',
  });

export const deleteAITask = (id: number | string) =>
  request<boolean>({
    url: `/ai/tasks/${id}`,
    method: 'delete',
  });
