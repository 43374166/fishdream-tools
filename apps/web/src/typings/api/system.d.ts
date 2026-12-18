/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  /**
   * namespace System
   *
   * backend api module: "system"
   */
  namespace System {
    /** 部门 */
    type Dept = Common.CommonRecord<{
      /** 部门主键 */
      deptId: CommonType.IdType;
      id: CommonType.IdType;
      /** 父部门ID */
      parentId: CommonType.IdType;
      /** 部门名称 */
      deptName: string;
      /** 部门编码 */
      deptCode: string;
      /** 排序 */
      orderNum: number;
      /** 负责人 */
      leader: string;
      /** 联系电话 */
      phone: string;
      /** 邮箱 */
      email: string;
      /** 状态 */
      status: string;
      /** 备注 */
      remark: string;
    }>;

    /** 部门搜索参数 */
    type DeptSearchParams = CommonType.RecordNullable<
      Pick<Api.System.Dept, 'deptName' | 'deptCode'> & Api.Common.CommonSearchParams
    >;

    /** 部门操作参数 */
    type DeptOperateParams = CommonType.RecordNullable<
      Pick<Api.System.Dept, 'id' | 'parentId' | 'deptName' | 'deptCode' | 'orderNum' | 'leader' | 'phone' | 'email' | 'status' | 'remark'>
    >;

    /** 部门列表 */
    type DeptList = Api.Common.PaginatingQueryRecord<Dept>;

    /** 角色 */
    type Role = Common.CommonRecord<{
      /** 角色主键 */
      roleId: CommonType.IdType;
      id: CommonType.IdType;
      /** 角色名称 */
      roleName: string;
      /** 角色标识 */
      roleKey: string;
      /** 角色排序 */
      roleSort: number;
      /** 数据范围 */
      dataScope: string;
      /** 状态 */
      status: string;
      /** 备注 */
      remark: string;
    }>;

    /** 角色搜索参数 */
    type RoleSearchParams = CommonType.RecordNullable<
      Pick<Api.System.Role, 'roleName' | 'roleKey'> & Api.Common.CommonSearchParams
    >;

    /** 角色操作参数 */
    type RoleOperateParams = CommonType.RecordNullable<
      Pick<Api.System.Role, 'id' | 'roleId' | 'roleName' | 'roleKey' | 'roleSort' | 'dataScope' | 'status' | 'remark'> & {
        /** 菜单权限ID列表 */
        menuIds?: CommonType.IdType[];
      }
    >;

    /** 角色列表 */
    type RoleList = Api.Common.PaginatingQueryRecord<Role>;

    /** 角色信息 */
    type Role = {
      /** 角色ID */
      roleId: CommonType.IdType;
      /** 角色名称 */
      roleName: string;
      /** 角色权限字符串 */
      roleKey: string;
    };

    /** 系统用户 */
    type SystemUser = Common.CommonRecord<{
      /** 用户主键 */
      userId: CommonType.IdType;
      id: CommonType.IdType;
      /** 部门ID */
      deptId: CommonType.IdType;
      /** 用户名 */
      username: string;
      /** 昵称 */
      nickname: string;
      /** 邮箱 */
      email: string;
      /** 手机号 */
      phone: string;
      /** 性别 */
      gender: string;
      /** 头像 */
      avatar: string;
      /** 状态 */
      status: string;
      /** 最后登录IP */
      loginIp: string;
      /** 最后登录时间 */
      loginDate: string;
      /** 备注 */
      remark: string;
      /** 用户角色信息 */
      roles: Role;
    }>;

    /** 系统用户搜索参数 */
    type SystemUserSearchParams = CommonType.RecordNullable<
      Pick<Api.System.SystemUser, 'username' | 'nickname'> & Api.Common.CommonSearchParams
    >;

    /** 系统用户操作参数 */
    type SystemUserOperateParams = CommonType.RecordNullable<
      Pick<Api.System.SystemUser, 'id' | 'userId' | 'deptId' | 'username' | 'nickname' | 'email' | 'phone' | 'sex' | 'status' | 'remark'> & {
        /** 密码 */
        password?: string;
        /** 角色ID列表 */
        roleId?: CommonType.IdType;
      }
    >;

    /** 系统用户列表 */
    type SystemUserList = Api.Common.PaginatingQueryRecord<SystemUser>;

    /** 字典类型 */
    type DictType = Common.CommonRecord<{
      /** 字典主键 */
      dictId: CommonType.IdType;
      id: CommonType.IdType;
      /** 字典名称 */
      dictName: string;
      /** 字典类型 */
      dictType: string;
      /** 备注 */
      remark: string;
    }>;

    /** dict type search params */
    type DictTypeSearchParams = CommonType.RecordNullable<
      Pick<Api.System.DictType, 'dictName' | 'dictType'> & Api.Common.CommonSearchParams
    >;

    /** dict type operate params */
    type DictTypeOperateParams = CommonType.RecordNullable<
      Pick<Api.System.DictType, 'id' | 'dictName' | 'dictType' | 'remark'>
    >;

    /** dict type list */
    type DictTypeList = Api.Common.PaginatingQueryRecord<DictType>;

    /** 字典数据 */
    type DictData = Common.CommonRecord<{
      // 字典数据主键
      dictDataId: CommonType.IdType;
      id: CommonType.IdType;
      /** 类型ID */
      dictTypeId: CommonType.IdType;
      /** 样式属性（其他样式扩展） */
      cssClass: string;
      /** 字典编码 */
      dictCode: CommonType.IdType;
      /** 字典标签 */
      dictLabel: string;
      /** 字典排序 */
      dictSort: number;
      /** 字典类型 */
      dictType: string;
      /** 字典键值 */
      dictValue: string;
      /** 是否默认（Y是 N否） */
      isDefault: Common.YesOrNoStatus;
      /** 表格回显样式 */
      listClass: NaiveUI.ThemeColor;
      /** 备注 */
      remark: string;
    }>;

    /** dict data search params */
    type DictDataSearchParams = CommonType.RecordNullable<
      Pick<Api.System.DictData, 'dictLabel' | 'dictTypeId'> & Api.Common.CommonSearchParams
    >;

    /** dict data operate params */
    type DictDataOperateParams = CommonType.RecordNullable<
      Pick<
        Api.System.DictData,
        | 'dictCode'
        | 'dictSort'
        | 'dictLabel'
        | 'dictValue'
        | 'dictType'
        | 'cssClass'
        | 'listClass'
        | 'isDefault'
        | 'remark'
        | 'id'
        | 'dictTypeId'
      >
    >;

    /** dict data list */
    type DictDataList = Api.Common.PaginatingQueryRecord<DictData>;

    // menu data
    type Menu = Common.CommonRecord<{
      // 菜单主键
      id: CommonType.IdType;
      // 菜单名称
      name: string;
      // 父菜单主键
      parentId: CommonType.IdType;
      // 菜单类型：C 目录、M 菜单、B 按钮
      //
      // 必须与后端 internal/menu/dto.go 的 MenuForm.Type 注释、以及字典
      // sys_menu_type（目录=C、菜单=M）保持一致 —— 这里原本写的是 'F'，
      // 但全项目（含后端）从未出现过 'F'，按钮实际是 'B'。
      type: 'C' | 'M' | 'B';
      // 菜单图标
      icon: string;
      // 路由地址
      url: string;
      // 权限标识
      perms: string;
      // 菜单排序
      orderNum: number;
      // 是否显示 0 否 1 是
      isShow: number;
      // 状态 0 禁用 1 启用
      status: number;
      // 组件
      component: string;
      // 备注
      remark: string;
      // 子菜单
      children?: Menu[]
    }>;

    type MenuList = Api.Common.PaginatingQueryRecord<Menu>;

    /** 删除菜单的返回：被删除的菜单 ID（含自身与全部后代） */
    type MenuDeleteResult = {
      deleted_ids: number[];
    };

    /** dict data operate params */
    type MenuOperateParams = CommonType.RecordNullable<
      Pick<
        Api.System.Menu,
        'id'
        | 'parentId'
        | 'name'
        | 'url'
        | 'icon'
        | 'status'
        | 'perms'
        | 'component'
        | 'remark'
        | 'children'
        | 'type'
        | 'orderNum'
        | 'isShow'
      >
    >;

    /** file data */
    type FileInfo = Common.CommonRecord<{
      // 文件主键
      id: CommonType.IdType;
      // 原始文件名
      fileName: string;
      // 文件 MD5
      fileHash: string;
      // 文件大小（字节）
      fileSize: number;
      // mime 类型
      mimeType: string;
      // 扩展名（含点，如 .png）
      ext: string;
      // 存储相对路径 / OBS 对象 Key
      storePath: string;
      // 访问 url
      url: string;
      // 是否回收站：0 正常 1 回收站
      isDeleted: number;
      // 进入回收站时间
      deletedAt: string;
      // 创建时间
      createTime: string;
    }>;

    /** file list */
    type FileList = Api.Common.PaginatingQueryRecord<FileInfo>;

    /** 站内通知 */
    type Notification = {
      /** 通知主键 */
      id: CommonType.IdType;
      /** 标题 */
      title: string;
      /** 正文 */
      content: string;
      /** 类型：字典 sys_notice_type */
      type: string;
      /** 级别：字典 sys_notice_level */
      level: string;
      /** 关联业务类型 */
      bizType: string;
      /** 关联业务ID */
      bizId: string;
      /** 点击跳转的前端路由 */
      link: string;
      /** 发布人 */
      publisher: string;
      /** 创建时间 */
      createTime: string;
      /** 当前用户是否已读：0 未读 1 已读 */
      isRead: number;
    };

    /** 站内通知搜索参数 */
    type NotificationSearchParams = CommonType.RecordNullable<
      Pick<Api.System.Notification, 'type'> & {
        isRead?: number | 'all';
        keyword?: string;
        pageNum?: number;
        pageSize?: number;
      }
    >;

    /** 站内通知列表 */
    type NotificationList = Api.Common.PaginatingQueryRecord<Notification>;

    /** 操作日志 */
    type OperationLog = {
      /** 日志主键 */
      id: CommonType.IdType;
      /** 操作人ID */
      userId: CommonType.IdType;
      /** 操作人用户名 */
      username: string;
      /** 业务模块：字典 sys_oper_module */
      module: string;
      /** 动作：字典 sys_oper_action */
      action: string;
      /** HTTP 方法 */
      method: string;
      /** 请求路径 */
      path: string;
      /** 查询串 */
      query: string;
      /** 来源 IP */
      ip: string;
      /** 浏览器 UA */
      userAgent: string;
      /** 结果：0 失败 1 成功 */
      status: number;
      /** HTTP 状态码 */
      httpStatus: number;
      /** 耗时（毫秒） */
      durationMs: number;
      /** 请求体（已脱敏、截断） */
      requestBody: string;
      /** 错误信息 */
      errorMsg: string;
      /** 创建时间 */
      createTime: string;
    };

    /** 操作日志搜索参数 */
    type OperationLogSearchParams = CommonType.RecordNullable<
      Pick<Api.System.OperationLog, 'username' | 'module' | 'action'> & {
        keyword?: string;
        status?: number | 'all';
        startTime?: string;
        endTime?: string;
        pageNum?: number;
        pageSize?: number;
      }
    >;

    /** 操作日志列表 */
    type OperationLogList = Api.Common.PaginatingQueryRecord<OperationLog>;
  }
}

