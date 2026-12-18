import React, { useMemo } from "react";
import { SideSheet } from "@douyinfe/semi-ui";
import {
  IconAlertTriangle,
  IconClose,
  IconEdit,
  IconList,
  IconPause,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconUserGroup,
  IconWrench,
} from "@douyinfe/semi-icons";
import dayjs from "dayjs";
import { parseEmployeeIds } from "@/utils/textile";
import { statusMeta } from "../constants";
import type { MachineActionMode } from "./StartMachineModal";

type Props = {
  visible: boolean;
  machine: Api.Textile.Machine | null;
  staffMap: Map<number, string>;
  isMobile: boolean;
  onClose: () => void;
  onAction: (mode: MachineActionMode) => void;
  onStatus: (status: Api.Textile.MachineStatus) => void;
  onOpenOrder: (orderId: number) => void;
  onEditOrder: () => void;
  onCreateOrder: () => void;
};

function durationText(start?: string) {
  if (!start) return "—";
  const startAt = dayjs(start);
  if (!startAt.isValid()) return "—";
  const minutes = Math.max(0, dayjs().diff(startAt, "minute"));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return `${hours}小时 ${mins}分`;
  return `${mins}分钟`;
}

export default function MachineDetailSheet({
  visible,
  machine,
  staffMap,
  isMobile,
  onClose,
  onAction,
  onStatus,
  onOpenOrder,
  onEditOrder,
  onCreateOrder,
}: Props) {
  const meta = statusMeta(machine?.status);

  const workers = useMemo(() => {
    return parseEmployeeIds(machine?.employeeIds)
      .map((id) => ({ id, name: staffMap.get(id) }))
      .filter((item) => Boolean(item.name)) as Array<{ id: number; name: string }>;
  }, [machine?.employeeIds, staffMap]);

  if (!machine) return null;

  const running = machine.status === "running";
  const idle = machine.status === "idle" || !machine.status;
  const faultOrMaintenance =
    machine.status === "fault" || machine.status === "maintenance";

  return (
    <SideSheet
      visible={visible}
      onCancel={onClose}
      placement={isMobile ? "bottom" : "right"}
      width={isMobile ? "100%" : 440}
      height={isMobile ? "78vh" : undefined}
      title={null}
      headerStyle={{ display: "none" }}
      className="mc-detail-sheet"
    >
      <div
        className="mc-detail"
        style={
          isMobile
            ? { minHeight: "100%", height: "100%", overflowY: "auto" }
            : undefined
        }
      >
        <button
          type="button"
          className="mc-detail__close"
          onClick={onClose}
          aria-label="关闭机台详情"
        >
          <IconClose />
        </button>
        <div
          className="mc-detail__hero"
          style={{ ["--status-color" as any]: meta.color }}
        >
          <div className="mc-detail__no">
            {String(machine.machineNo).padStart(2, "0")}
          </div>
          <div className="mc-detail__hero-main">
            <strong>{machine.model} 锭机型</strong>
            <span>
              {machine.zone} 区 · {machine.spindleCount} 锭 · 机台 ID {machine.id}
            </span>
          </div>
          <span className="mc-status-pill">
            <i />
            {meta.label}
          </span>
        </div>

        <div className="mc-detail__grid">
          <div className="mc-detail__cell">
            <span>当前订单</span>
            <strong>{machine.currentOrderNo || "未派单"}</strong>
          </div>
          <div className="mc-detail__cell">
            <span>规格</span>
            <strong>{machine.currentOrderSpec || "—"}</strong>
          </div>
          <div className="mc-detail__cell">
            <span>锭速</span>
            <strong className="is-mono">{machine.speed ? `${machine.speed} r/min` : "—"}</strong>
          </div>
          <div className="mc-detail__cell">
            <span>本次运行时长</span>
            <strong className="is-mono">{durationText(machine.runStartedAt)}</strong>
          </div>
        </div>

        <div className="mc-detail__section">
          <div className="mc-detail__section-title">
            <span>当班员工</span>
            <span>{workers.length} 人</span>
          </div>
          {workers.length ? (
            <div className="mc-workers">
              {workers.map((worker) => (
                <span className="mc-worker" key={worker.id}>
                  <i>{worker.name.charAt(0)}</i>
                  {worker.name}
                </span>
              ))}
            </div>
          ) : (
            <div className="mc-empty-workers">还没有分配员工</div>
          )}
        </div>

        {machine.statusNote && (
          <div className="mc-modal__hint" style={{ marginBottom: 12 }}>
            <span style={{ flex: "0 0 auto" }}>备注</span>
            <span style={{ color: "#cbd5e1" }}>{machine.statusNote}</span>
          </div>
        )}

        {machine.currentOrderId && (
          <div className="mc-detail__section">
            <div className="mc-detail__section-title">
              <span>生产任务</span>
              <button
                type="button"
                onClick={() => onOpenOrder(machine.currentOrderId as number)}
                style={{
                  border: 0,
                  background: "transparent",
                  color: "#5eead4",
                  fontSize: 10,
                  cursor: "pointer",
                  display: "inline-flex",
                  gap: 3,
                  alignItems: "center",
                }}
              >
                <IconList />
                查看订单
              </button>
            </div>
            <div className="mc-detail__order">
              <strong>{machine.currentOrderNo}</strong>
              <span>
                {machine.currentOrderSpec || "未填写规格"} · 已运行{" "}
                {durationText(machine.runStartedAt)}
              </span>
            </div>
          </div>
        )}

        <div className="mc-actions">
          {machine.currentOrderId && (
            <button
              type="button"
              className="mc-action-btn"
              onClick={onEditOrder}
            >
              <IconEdit />
              编辑当前订单
            </button>
          )}
          <button
            type="button"
            className={`mc-action-btn ${
              !machine.currentOrderId ? "is-full" : ""
            }`}
            onClick={onCreateOrder}
          >
            <IconPlus />
            新建订单
          </button>

          {idle && (
            <button
              type="button"
              className="mc-action-btn is-primary is-full"
              onClick={() => onAction("start")}
            >
              <IconPlay />
              开机 / 派发订单
            </button>
          )}

          {running && (
            <>
              <button
                type="button"
                className="mc-action-btn is-primary"
                onClick={() => onAction("order")}
              >
                <IconRefresh />
                更换订单
              </button>
              <button
                type="button"
                className="mc-action-btn"
                onClick={() => onAction("employees")}
              >
                <IconUserGroup />
                分配员工
              </button>
            </>
          )}

          {faultOrMaintenance && (
            <button
              type="button"
              className="mc-action-btn is-primary is-full"
              onClick={() => {
                if (machine.currentOrderId) {
                  onStatus("running");
                } else {
                  onAction("start");
                }
              }}
            >
              <IconPlay />
              恢复运行
            </button>
          )}

          {idle && (
            <button
              type="button"
              className="mc-action-btn is-full"
              onClick={() => onAction("employees")}
            >
              <IconUserGroup />
              分配员工
            </button>
          )}

          {!idle && (
            <button
              type="button"
              className="mc-action-btn is-warn"
              onClick={() => onStatus("fault")}
            >
              <IconAlertTriangle />
              标记故障
            </button>
          )}

          {!idle && (
            <button
              type="button"
              className="mc-action-btn"
              onClick={() => onStatus("maintenance")}
            >
              <IconWrench />
              保养中
            </button>
          )}

          {!idle && (
            <button
              type="button"
              className="mc-action-btn is-danger is-full"
              onClick={() => onStatus("idle")}
            >
              <IconPause />
              停机并结束当前订单
            </button>
          )}

          {faultOrMaintenance && (
            <button
              type="button"
              className="mc-action-btn is-full"
              onClick={() => onAction("employees")}
            >
              <IconUserGroup />
              重新分配员工
            </button>
          )}
        </div>

        <div
          style={{
            marginTop: 14,
            fontSize: 9.5,
            color: "#475569",
            textAlign: "center",
            lineHeight: 1.6,
          }}
        >
          点击 3D 机台或 2D 平面图上的机台可切换当前选中
          <br />
          数据更新时间：{machine.updateTime || "—"}
        </div>
      </div>
    </SideSheet>
  );
}
