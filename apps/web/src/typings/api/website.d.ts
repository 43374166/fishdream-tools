/**
 * Namespace Api
 *
 * 官网留言模块（后端 internal/website，官网联系表单留言）
 */
declare namespace Api {
  namespace Website {
    /** 官网留言 */
    type WebsiteMessage = {
      /** 主键 */
      id: CommonType.IdType;
      /** 姓名 */
      name: string;
      /** 联系电话 */
      phone: string;
      /** 需求类型，逗号分隔，如 "Web,小程序" */
      demandTypes: string;
      /** 需求描述 */
      message: string;
      /** 来源，默认「官网」 */
      source: string;
      /** 提交页 URL */
      pageUrl: string;
      /** 提交方 IP */
      ip: string;
      /** 状态：0 待跟进、1 已联系、2 已关闭 */
      status: number;
      /** 跟进备注 */
      remark: string;
      /** 提交时间 */
      createTime: string;
      /** 更新时间 */
      updateTime: string;
    };

    /** 搜索参数 */
    type WebsiteMessageSearchParams = CommonType.RecordNullable<
      {
        /** 模糊关键字（姓名 / 电话 / 需求描述），空 = 不过滤 */
        keyword?: string;
        /** 状态：0 待跟进、1 已联系、2 已关闭，空 = 全部 */
        status?: number;
      } & Api.Common.CommonSearchParams
    >;

    /** 留言列表 */
    type WebsiteMessageList = Api.Common.PaginatingQueryRecord<WebsiteMessage>;

    /** 更新留言状态（跟进）参数 */
    type WebsiteMessageStatusParams = {
      /** 状态：0 待跟进、1 已联系、2 已关闭 */
      status: number;
      /** 跟进备注 */
      remark?: string;
    };

    /** 待跟进留言数量 */
    type WebsiteMessageUnreadCount = {
      /** 待跟进条数 */
      count: number;
    };
  }
}
