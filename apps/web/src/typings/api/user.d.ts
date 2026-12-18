/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  /**
   * namespace User
   *
   * backend api module: "User"
   */
  namespace User {
    /** 用户扩展信息 */
    interface UserInfo {
      /** 扩展信息ID */
      id: number;
      /** 关联用户ID */
      userId: number;
      /** 用户昵称 */
      nickname: string;
      /** 头像URL */
      avatar: string;
      /** 性别(0-未知 1-男 2-女) */
      gender: number;
      /** 生日 */
      birthday: string;
      /** 个性签名 */
      signature: string;
      /** 创建时间 */
      createdAt: string;
      /** 更新时间 */
      updatedAt: string;
    }

    /** 用户个人信息 */
    interface UserProfile {
      /** 用户ID */
      id: number;
      /** 用户名 */
      username: string;
      /** 邮箱 */
      email: string;
      /** 手机号 */
      phone: string;
      /** 状态 */
      status: number;
      /** 最后登录时间 */
      lastLoginTime: string;
      /** 创建时间 */
      createdAt: string;
      /** 更新时间 */
      updatedAt: string;
      /** 用户扩展信息 */
      userInfo?: UserInfo;
      /** 用户角色 */
      roles: string[];
      /** 用户权限 */
      permissions: string[];
      /** 是否为超级管理员 */
      superadmin: boolean;
      /** QQ 绑定状态 */
      qqBinding?: QQBinding;
    }

    interface QQBinding {
      /** 是否已绑定 QQ */
      bound: boolean;
      /** QQ 昵称 */
      nickname: string;
      /** QQ 头像 */
      avatarUrl: string;
      /** 绑定时间 */
      boundAt: string;
      /** 是否允许解绑（QQ 自动创建的账号不可解绑） */
      canUnbind: boolean;
    }

    /** 更新个人信息请求 */
    interface UpdateProfileRequest {
      /** 邮箱 */
      email: string;
      /** 手机号 */
      phone: string;
    }

    /** 修改密码请求 */
    interface ChangePasswordRequest {
      /** 用户ID */
      id?: CommonType.IdType;
      /** 旧密码 */
      oldPassword?: string;
      /** 新密码 */
      newPassword: string;
    }

    /** 上传头像响应 */
    interface UploadAvatarResponse {
      /** 头像URL */
      avatarUrl: string;
      /** 上传成功状态 */
      success: boolean;
    }
  }
}
