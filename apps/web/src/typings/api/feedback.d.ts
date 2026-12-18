declare namespace Api {
  namespace Feedback {
    interface SubmitPayload {
      /** 功能建议 / 问题反馈 / 界面体验 / 性能问题 / 其他 */
      type: string;
      /** 反馈正文 */
      message: string;
      /** 可选联系方式（邮箱 / QQ / 手机号） */
      contact?: string;
      /** 提交时所在页面 */
      pageUrl?: string;
      /** 蜜罐字段，正常用户不填写 */
      website?: string;
    }

    interface SubmitResult {
      id: number;
      status: number;
    }
  }
}
