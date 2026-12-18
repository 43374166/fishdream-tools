import { request } from '@/utils/request';

export const fetchContracts = (params: {
  pageNum: number;
  pageSize: number;
  status?: string;
  keyword?: string;
}) =>
  request<{ rows: Api.Contract.ContractListItem[]; total: number }>({
    url: '/contracts',
    method: 'get',
    params,
  });

export const fetchContractStats = () =>
  request<Api.Contract.Stats>({
    url: '/contracts/stats',
    method: 'get',
  });

export const fetchContract = (id: number | string) =>
  request<Api.Contract.Contract>({
    url: `/contracts/${id}`,
    method: 'get',
  });

export const createContract = (data: Api.Contract.SaveRequest) =>
  request<Api.Contract.Contract>({
    url: '/contracts',
    method: 'post',
    data,
    headers: {
      repeatSubmit: false,
    },
  });

export const updateContract = (
  id: number | string,
  data: Api.Contract.SaveRequest
) =>
  request<Api.Contract.Contract>({
    url: `/contracts/${id}`,
    method: 'put',
    data,
    headers: {
      repeatSubmit: false,
    },
  });

export const deleteContract = (id: number | string) =>
  request<boolean>({
    url: `/contracts/${id}`,
    method: 'delete',
  });

export const normalizeContractFormatting = (id: number | string) =>
  request<Api.Contract.Contract>({
    url: `/contracts/${id}/normalize`,
    method: 'post',
    headers: {
      repeatSubmit: false,
    },
  });

export const importContractFile = (data: Api.Contract.ImportRequest) =>
  request<Api.Contract.Contract>({
    url: '/contracts/import',
    method: 'post',
    data,
    timeout: 2 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const generateContractDraft = (data: Api.Contract.AIDraftRequest) =>
  request<Api.Contract.AIDraftResponse>({
    url: '/contracts/ai-draft',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });
