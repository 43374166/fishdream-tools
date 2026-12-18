import React, { useEffect, useMemo, useState } from "react";
import { Button, Modal, Select, Toast } from "@douyinfe/semi-ui";
import {
  fetchAssignMachineEmployees,
  fetchAssignMachineOrder,
  fetchStartMachine,
} from "@/api/Textile";
import { joinEmployeeIds, parseEmployeeIds } from "@/utils/textile";

export type MachineActionMode = "start" | "order" | "employees";

type Props = {
  visible: boolean;
  mode: MachineActionMode;
  machine: Api.Textile.Machine | null;
  staff: Api.Textile.Staff[];
  orders: Api.FactoryOrders.FactoryOrders[];
  isMobile: boolean;
  onCancel: () => void;
  onSaved: () => void;
};

const TITLES: Record<MachineActionMode, string> = {
  start: "开机 / 派单",
  order: "更换生产订单",
  employees: "分配机台员工",
};

// Semi Select 的泛型在 value 为 number 时会触发 TS 的深度实例化限制；
// 这里只做运行时选择器，用 any 保留完整行为，避免 typecheck 爆栈。
const AnySelect = Select as any;

export default function StartMachineModal({
  visible,
  mode,
  machine,
  staff,
  orders,
  isMobile,
  onCancel,
  onSaved,
}: Props) {
  const [orderId, setOrderId] = useState<number | undefined>();
  const [employeeIds, setEmployeeIds] = useState<number[]>([]);
  const [remark, setRemark] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible || !machine) return;
    setOrderId(machine.currentOrderId || undefined);
    setEmployeeIds(parseEmployeeIds(machine.employeeIds));
    setRemark("");
    setLoading(false);
  }, [visible, machine, mode]);

  const staffOptions = useMemo(
    () =>
      staff
        .filter((item) => item.status !== 0 && item.id)
        .map((item) => ({
          value: item.id as number,
          label: item.employeeNo
            ? `${item.name} · ${item.employeeNo}`
            : item.name,
        })),
    [staff]
  );

  const orderOptions = useMemo(
    () =>
      orders
        .filter((order) => order.id != null)
        .map((order) => ({
          value: Number(order.id),
          label: `${order.orderNo}${order.model ? ` · ${order.model}机型` : ""}${order.specification ? ` · ${order.specification}` : ""}`,
        })),
    [orders]
  );

  const handleSubmit = async () => {
    if (!machine?.id) return;
    if (mode === "order" && !orderId) {
      Toast.warning("请选择要分发的订单");
      return;
    }

    setLoading(true);
    try {
      const staffText = joinEmployeeIds(employeeIds);
      let result;
      if (mode === "start") {
        result = await fetchStartMachine({
          id: machine.id,
          orderId: orderId || null,
          employeeIds: staffText,
          remark,
        });
      } else if (mode === "order") {
        result = await fetchAssignMachineOrder({
          id: machine.id,
          orderId: orderId as number,
        });
      } else {
        result = await fetchAssignMachineEmployees({
          id: machine.id,
          employeeIds: staffText,
        });
      }

      if (result.error) {
        Toast.error(result.error.message || "操作失败");
        return;
      }
      Toast.success(
        mode === "start"
          ? "机台已开机"
          : mode === "order"
            ? "订单已分发"
            : "员工已分配"
      );
      onSaved();
      onCancel();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      title={
        machine
          ? `${TITLES[mode]} · ${String(machine.machineNo).padStart(2, "0")} 号机`
          : TITLES[mode]
      }
      onCancel={onCancel}
      footer={null}
      width={isMobile ? "94vw" : 520}
      centered
      className="mc-modal"
    >
      <div className="mc-modal__hint">
        {mode === "start"
          ? "开机后可同时把订单分发给这台机台，并指定当班员工。订单可以稍后再派。"
          : mode === "order"
            ? "更换订单不会清空机台员工；如果机台正在运行，下一卷将按新订单工艺执行。"
            : "这里分配的是机台当班人员，与订单分配的人员相互独立，可同时存在。"}
      </div>

      {(mode === "start" || mode === "order") && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "var(--mc-muted)", marginBottom: 6 }}>
            生产订单{mode === "start" ? "（可暂不选择）" : ""}
          </div>
          <AnySelect
            value={orderId as any}
            onChange={(value: any) => setOrderId(value ? Number(value) : undefined)}
            placeholder="搜索或选择订单"
            filter
            showClear
            optionList={orderOptions}
            style={{ width: "100%" }}
          />
          {mode === "start" && (
            <div className="mc-modal__hint" style={{ marginTop: 10, marginBottom: 0 }}>
              不选择订单也可以开机空转，之后在机台详情里随时补派订单。
            </div>
          )}
        </div>
      )}

      {(mode === "start" || mode === "employees") && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "var(--mc-muted)", marginBottom: 6 }}>
            当班员工
          </div>
          <AnySelect
            multiple
            filter
            value={employeeIds as any}
            onChange={(value: any) => setEmployeeIds((value as number[]) || [])}
            placeholder={
              staffOptions.length ? "选择员工（可多选）" : "暂无在职员工，请先添加人员"
            }
            optionList={staffOptions}
            maxTagCount={isMobile ? 2 : 4}
            style={{ width: "100%" }}
          />
        </div>
      )}

      {mode === "start" && (
        <div style={{ marginBottom: 4 }}>
          <div style={{ fontSize: 11, color: "var(--mc-muted)", marginBottom: 6 }}>
            开机备注
          </div>
          <textarea
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
            placeholder="如：换批、调试、临时开机等"
            rows={2}
            style={{
              width: "100%",
              resize: "vertical",
              borderRadius: 9,
              border: "1px solid rgba(148,163,184,.16)",
              background: "rgba(17,31,52,.8)",
              color: "#e2e8f0",
              padding: "9px 10px",
              fontSize: 12,
              outline: "none",
              fontFamily: "inherit",
            }}
          />
        </div>
      )}

      <div className="mc-modal__actions" style={{ marginTop: 16 }}>
        <Button onClick={onCancel} style={{ borderRadius: 9 }}>
          取消
        </Button>
        <Button
          type="primary"
          theme="solid"
          loading={loading}
          onClick={handleSubmit}
          style={{ borderRadius: 9 }}
        >
          {mode === "start" ? "确认开机" : mode === "order" ? "分发订单" : "保存分配"}
        </Button>
      </div>
    </Modal>
  );
}
