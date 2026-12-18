import React, { useEffect, useState } from "react";
import { Button, Modal } from "@douyinfe/semi-ui";
import { IconDownload } from "@douyinfe/semi-icons";

type Scope = "all" | "selected";

type Props = {
  visible: boolean;
  selectedCount: number;
  loading?: boolean;
  onCancel: () => void;
  onExport: (scope: Scope) => void;
  onDownloadTemplate: () => void;
};

/**
 * 导出弹窗：明确告诉用户模板长什么样、导出范围和背景色。
 * 预览条直接用 CSS 复刻模板的四个分区色，减少“导出来不对”的沟通成本。
 */
export default function ExportDialog({
  visible,
  selectedCount,
  loading,
  onCancel,
  onExport,
  onDownloadTemplate,
}: Props) {
  const [scope, setScope] = useState<Scope>(selectedCount > 0 ? "selected" : "all");

  useEffect(() => {
    if (visible) {
      setScope(selectedCount > 0 ? "selected" : "all");
    }
  }, [visible, selectedCount]);

  return (
    <Modal
      visible={visible}
      title="导出 Excel"
      onCancel={onCancel}
      footer={null}
      width={520}
      centered
      className="tx-export-modal"
    >
      <div className="tx-export-preview">
        <div className="tx-export-preview__title">纺织订单生产记录表</div>
        <div className="tx-export-preview__groups">
          <span>基础信息</span>
          <span>工艺参数</span>
          <span>原料与计算</span>
          <span>人员</span>
        </div>
        <div className="tx-export-preview__rows">
          {Array.from({ length: 12 }).map((_, index) => (
            <span key={index} />
          ))}
        </div>
      </div>

      <div
        className={`tx-export-option ${scope === "selected" ? "is-active" : ""}`}
        onClick={() => selectedCount > 0 && setScope("selected")}
        style={{ opacity: selectedCount > 0 ? 1 : 0.5 }}
      >
        <input type="radio" checked={scope === "selected"} readOnly />
        <div>
          <strong>只导出已选（{selectedCount} 条）</strong>
          <span>仅导出当前页勾选的订单；勾选状态可在列表中调整。</span>
        </div>
      </div>

      <div
        className={`tx-export-option ${scope === "all" ? "is-active" : ""}`}
        onClick={() => setScope("all")}
      >
        <input type="radio" checked={scope === "all"} readOnly />
        <div>
          <strong>导出当前筛选的全部订单</strong>
          <span>
            会按当前搜索条件自动翻页取全量数据，适合月底对账或整批交付。
          </span>
        </div>
      </div>

      <div className="tx-upload-hint" style={{ marginBottom: 14 }}>
        导出保留模板中的分区背景色、边框、列宽、冻结表头与 A3 横向打印设置；
        正式文件包含「订单汇总」「工艺参数」两张数据表。
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <Button onClick={onDownloadTemplate} icon={<IconDownload />} style={{ borderRadius: 10 }}>
          下载模板
        </Button>
        <div style={{ display: "flex", gap: 8 }}>
          <Button onClick={onCancel} style={{ borderRadius: 10 }}>
            取消
          </Button>
          <Button
            type="primary"
            theme="solid"
            loading={loading}
            onClick={() => onExport(scope)}
            style={{ borderRadius: 10 }}
          >
            开始导出
          </Button>
        </div>
      </div>
    </Modal>
  );
}
