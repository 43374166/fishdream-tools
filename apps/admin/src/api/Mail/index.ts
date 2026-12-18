import { request } from '@/utils/request';

export const fetchMailSettings = () =>
  request<Api.MailAdmin.Settings>({
    url: '/mail/admin/settings',
    method: 'get',
  });

export const saveMailSettings = (data: Api.MailAdmin.UpdateSettings) =>
  request<Api.MailAdmin.Settings>({
    url: '/mail/admin/settings',
    method: 'put',
    data,
  });

export const sendMailTest = (to: string) =>
  request<Api.MailAdmin.TestResult>({
    url: '/mail/admin/test',
    method: 'post',
    data: { to },
    timeout: 60_000,
    headers: { repeatSubmit: false },
  });

export const fetchMailAudienceCounts = () =>
  request<Api.MailAdmin.AudienceCounts>({
    url: '/mail/admin/audience-counts',
    method: 'get',
  });

export const broadcastMail = (data: Api.MailAdmin.BroadcastPayload) =>
  request<Api.MailAdmin.BroadcastResult>({
    url: '/mail/admin/broadcast',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: { repeatSubmit: false },
  });
