import { request } from "@/utils/request";

// 获取用户个人信息
export const fetchGetUserProfile = () => {
  return request<Api.User.UserProfile>({
    url: '/api/user/profile',
    method: 'get'
  });
};

// 更新用户个人信息
export const fetchUpdateUserProfile = (data: Api.User.UpdateProfileRequest) => {
  return request<boolean>({
    url: '/api/user/profile',
    method: 'put',
    data
  });
};

// 上传头像
export const fetchUploadAvatar = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);

  return request<Api.User.UploadAvatarResponse>({
    url: '/api/user/avatar',
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });
};

// 修改密码
export const fetchChangePassword = (data: Api.User.ChangePasswordRequest) => {
  return request<boolean>({
    url: '/api/user/change-password',
    method: 'post',
    data
  });
};
