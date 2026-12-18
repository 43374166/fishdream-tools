/**
 * Namespace Api
 *
 * 反馈意见模块（后端 internal/website，工具内反馈 + 官网联系留言）
 */
declare namespace Api {
  namespace Website {
    /** 反馈意见 */
    type WebsiteMessage = {
      /** 主键 */
      id: CommonType.IdType;
      /** 提交用户 ID（匿名官网留言为 0） */
      userId: number;
      /** 提交用户名 */
      username: string;
      /** 姓名 */
      name: string;
      /** 联系电话 */
      phone: string;
      /** 反馈联系方式（邮箱 / QQ / 手机号） */
      contact: string;
      /** 公司名称 */
      company: string;
      /** 需求类型，逗号分隔，如 "Web,小程序" */
      demandTypes: string;
      /** 反馈内容 */
      message: string;
      /** 来源，例如「鱼梦工具」或「官网」 */
      source: string;
      /** 提交页 URL */
      pageUrl: string;
      /** 提交方 IP */
      ip: string;
      /** 浏览器 UA */
      userAgent: string;
      /** 状态：0 待处理、1 已处理、2 已关闭 */
      status: number;
      /** 处理备注 */
      remark: string;
      /** 提交时间 */
      createTime: string;
      /** 更新时间 */
      updateTime: string;
    };

    /** 搜索参数 */
    type WebsiteMessageSearchParams = CommonType.RecordNullable<
      {
        /** 模糊关键字（用户 / 联系方式 / 反馈内容），空 = 不过滤 */
        keyword?: string;
        /** 状态：0 待处理、1 已处理、2 已关闭，空 = 全部 */
        status?: number;
      } & Api.Common.CommonSearchParams
    >;

    /** 反馈列表 */
    type WebsiteMessageList = Api.Common.PaginatingQueryRecord<WebsiteMessage>;

    /** 更新反馈处理状态参数 */
    type WebsiteMessageStatusParams = {
      /** 状态：0 待处理、1 已处理、2 已关闭 */
      status: number;
      /** 处理备注 */
      remark?: string;
    };

    /** 待处理反馈数量 */
    type WebsiteMessageUnreadCount = {
      /** 待处理条数 */
      count: number;
    };
  }
}
