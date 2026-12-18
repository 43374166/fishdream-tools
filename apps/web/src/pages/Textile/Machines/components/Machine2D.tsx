import React, { useMemo, useState } from "react";
import { padNo, parseEmployeeIds } from "@/utils/textile";
import {
  MODEL_META,
  ZONE_ORDER,
  statusMeta,
} from "../constants";

const MIN_SCALE = 1;
const MAX_SCALE = 2.6;
const SCALE_STEP = 0.2;

type Props = {
  machines: Api.Textile.Machine[];
  staffMap: Map<number, string>;
  selectedNo: number | null;
  onSelect: (machine: Api.Textile.Machine) => void;
};

/**
 * 2D 鸟瞰图。
 * 按 234 / 216 / 320 三个机型分区，机台用窄长条表示（接近平面图里的机台投影），
 * 手机端每区自动换行，不依赖横向滚动。
 */
export default function Machine2D({
  machines,
  staffMap,
  selectedNo,
  onSelect,
}: Props) {
  const [scale, setScale] = useState(1);
  const zones = useMemo(
    () =>
      ZONE_ORDER.map((model) => {
        const list = machines
          .filter((machine) => Number(machine.model) === model)
          .sort((a, b) => a.machineNo - b.machineNo);
        const running = list.filter((machine) => machine.status === "running").length;
        const faults = list.filter((machine) => machine.status === "fault").length;
        return { model, list, running, faults };
      }),
    [machines]
  );

  return (
    <>
      <div className="mc2d">
        <div
          className="mc2d__floor"
          style={{ zoom: scale }}
          onDoubleClick={() => setScale((value) => (value > 1 ? 1 : 1.6))}
          title="双击放大 / 还原"
        >
        <div className="mc2d__floor-label">
          <span>
            <b>FLOOR PLAN</b> · 纺织车间平面图
          </span>
          <span>37 台 · 点击机台查看</span>
        </div>

        {zones.map((zone) => {
          const meta = MODEL_META[zone.model];
          const border = `color-mix(in srgb, ${meta.color} 28%, transparent)`;
          const tint = `color-mix(in srgb, ${meta.color} 6%, transparent)`;
          return (
            <section
              key={zone.model}
              className="mc2d-zone"
              style={{
                ["--zone-color" as any]: meta.color,
                ["--zone-border" as any]: border,
                ["--zone-tint" as any]: tint,
              }}
            >
              <header className="mc2d-zone__head">
                <span className="mc2d-zone__title">
                  <i />
                  {meta.label}机型
                </span>
                <span className="mc2d-zone__meta">
                  <span>{zone.list.length} 台</span>
                  <span>运行 {zone.running}</span>
                  {zone.faults > 0 && (
                    <span style={{ color: "#fca5a5" }}>故障 {zone.faults}</span>
                  )}
                </span>
              </header>

              <div
                className="mc2d-row"
                style={{ ["--mc-count" as any]: Math.max(zone.list.length, 1) }}
              >
                {zone.list.map((machine) => {
                  const status = statusMeta(machine.status);
                  const selected = selectedNo === machine.machineNo;
                  const workers = parseEmployeeIds(machine.employeeIds)
                    .map((id) => staffMap.get(id))
                    .filter(Boolean) as string[];
                  return (
                    <button
                      key={machine.id || machine.machineNo}
                      type="button"
                      className={`mc2d-machine is-${machine.status} ${selected ? "is-selected" : ""}`}
                      style={{ ["--status-color" as any]: status.color }}
                      onClick={() => onSelect(machine)}
                      title={`${machine.machineNo} 号 · ${status.label}${machine.currentOrderNo ? ` · ${machine.currentOrderNo}` : ""}`}
                    >
                      <span className="mc2d-machine__no">{padNo(machine.machineNo)}</span>
                      <span className="mc2d-machine__model">{machine.model} 锭</span>
                      <span className="mc2d-machine__dot" />
                      {workers.length > 0 && (
                        <span className="mc2d-machine__workers">
                          {workers.slice(0, 2).map((name) => (
                            <i key={name}>{name.charAt(0)}</i>
                          ))}
                        </span>
                      )}
                      <span className="mc2d-machine__order">
                        {machine.currentOrderNo || status.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        <div className="mc2d__aisle">
          <span>主通道 · MAIN AISLE</span>
        </div>
        </div>
      </div>

      <div className="mc2d-zoom" role="group" aria-label="平面图缩放">
        <button
          type="button"
          className="mc2d-zoom__btn"
          onClick={() =>
            setScale((value) => Math.max(MIN_SCALE, Number((value - SCALE_STEP).toFixed(1))))
          }
          disabled={scale <= MIN_SCALE}
          aria-label="缩小平面图"
          title="缩小"
        >
          −
        </button>
        <span className="mc2d-zoom__value">{Math.round(scale * 100)}%</span>
        <button
          type="button"
          className="mc2d-zoom__btn"
          onClick={() =>
            setScale((value) => Math.min(MAX_SCALE, Number((value + SCALE_STEP).toFixed(1))))
          }
          disabled={scale >= MAX_SCALE}
          aria-label="放大平面图"
          title="放大"
        >
          ＋
        </button>
        <button
          type="button"
          className="mc2d-zoom__reset"
          onClick={() => setScale(1)}
          disabled={scale === 1}
        >
          重置
        </button>
      </div>
    </>
  );
}
