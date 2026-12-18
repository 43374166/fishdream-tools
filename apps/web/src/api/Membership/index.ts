import { request } from '@/utils/request';

export const fetchMembershipStatus = () =>
  request<Api.Membership.Status>({
    url: '/membership/status',
    method: 'get',
  });

export const fetchMembershipPublicInfo = () =>
  request<Api.Membership.PublicInfo>({
    url: '/membership/public-info',
    method: 'get',
    headers: {
      isToken: false,
    },
  });
