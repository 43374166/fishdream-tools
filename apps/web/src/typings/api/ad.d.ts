/**
 * Namespace Api
 *
 * 广告位模块（后端 internal/ad）：后台「设置 -> 广告管理」维护的轮播广告，
 * 客户端（文件找回）与官网通过公开接口 GET /ad/list 匿名读取。
 */
declare namespace Api {
  namespace Ad {
    /** 广告位选项（后端白名单：app_banner=客户端，web_home=官网首页） */
    type AdPositionOption = {
      /** 存库的值 */
      value: string;
      /** 展示文案 */
      label: string;
    };

    /** 一条广告 */
    type AdItem = {
      /** 主键 */
      id: CommonType.IdType;
      /** 标题 */
      title: string;
      /** 图片地址（OBS/CDN 绝对地址，或站内相对路径） */
      imageUrl: string;
      /** 点击跳转地址，空表示不可点击 */
      linkUrl: string;
      /** 广告位标识 */
      position: string;
      /** 同广告位内排序（小的在前） */
      sort: number;
      /** 1=启用 0=停用 */
      status: number;
      /** 投放开始时间，空=立即生效 */
      startTime: string;
      /** 投放结束时间，空=长期有效 */
      endTime: string;
      /** 备注 */
      remark: string;
      /** 创建时间 */
      createTime: string;
      /** 更新时间 */
      updateTime: string;
    };

    /** 搜索参数 */
    type AdSearchParams = CommonType.RecordNullable<
      {
        /** 模糊关键字（标题 / 图片地址 / 跳转地址），空 = 不过滤 */
        keyword?: string;
        /** 广告位，空 = 全部 */
        position?: string;
        /** 状态：1 启用、0 停用，空 = 全部 */
        status?: number;
      } & Api.Common.CommonSearchParams
    >;

    /** 列表响应（后端返回 rows/total，前端按分页表格消费） */
    type AdList = Api.Common.PaginatingQueryRecord<AdItem>;

    /** 新增 / 修改参数 */
    type AdOperateParams = {
      /** 主键（新增时不需要） */
      id?: CommonType.IdType;
      /** 标题 */
      title: string;
      /** 图片地址 */
      imageUrl: string;
      /** 跳转地址（可空） */
      linkUrl?: string;
      /** 广告位 */
      position: string;
      /** 排序 */
      sort: number;
      /** 状态：1 启用、0 停用 */
      status: number;
      /** 投放开始时间（可空，格式 2026-09-27 12:00:00） */
      startTime?: string;
      /** 投放结束时间（可空） */
      endTime?: string;
      /** 备注（可空） */
      remark?: string;
    };

    /** 启用 / 停用参数 */
    type AdStatusParams = {
      /** 目标状态：1 启用、0 停用 */
      status: number;
    };
  }
}
