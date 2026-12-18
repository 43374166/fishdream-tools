import { request } from '@/utils/request';

export const fetchMembershipSettings = () =>
  request<Api.Membership.FeatureSettings>({
    url: '/membership/admin/settings',
    method: 'get',
  });

export const saveMembershipSettings = (
  data: Api.Membership.FeatureSettings
) =>
  request<Api.Membership.FeatureSettings>({
    url: '/membership/admin/settings',
    method: 'put',
    data,
  });

export const fetchMembershipUsers = (params: {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  filter?: string;
}) =>
  request<{ rows: Api.Membership.AdminUserItem[]; total: number }>({
    url: '/membership/admin/users',
    method: 'get',
    params,
  });

export const grantMembership = (
  userId: number,
  data: Api.Membership.GrantRequest
) =>
  request<Api.Membership.Membership>({
    url: `/membership/admin/users/${userId}/grant`,
    method: 'post',
    data,
  });

export const revokeMembership = (userId: number) =>
  request<boolean>({
    url: `/membership/admin/users/${userId}/revoke`,
    method: 'post',
  });
