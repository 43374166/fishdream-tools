import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Modal, Toast } from "@douyinfe/semi-ui";
import {
  IconGridView,
  IconLayers,
  IconMaximize,
  IconRefresh,
  IconServer,
} from "@douyinfe/semi-icons";
import { useNavigate } from "react-router-dom";
import {
  fetchGetFactoryOrderDetail,
  fetchGetFactoryOrderList,
} from "@/api/Order";
import {
  fetchAssignMachineOrder,
  fetchMachineList,
  fetchUpdateMachineStatus,
} from "@/api/Textile";
import { unwrapList } from "@/utils/textile";
import useIsMobile from "@/hooks/useIsMobile";
import useStaffOptions from "@/hooks/useStaffOptions";
import OrientationButton from "@/components/Textile/OrientationButton";
import Machine3D from "./components/Machine3D";
import Machine2D from "./components/Machine2D";
import MachineDetailSheet from "./components/MachineDetailSheet";
import StartMachineModal from "./components/StartMachineModal";
import CreateMachineOrderModal from "./components/CreateMachineOrderModal";
import OrderForm from "../Orders/modules/OrderForm";
import type { OrderOperateType } from "../Orders/modules/OrderForm";
import type { MachineActionMode } from "./components/StartMachineModal";
import type { CameraView } from "./FactoryScene";
import {
  MACHINE_STATUS_META,
  machineStats,
  statusMeta,
} from "./constants";

export default function MachinesPage() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const { staff } = useStaffOptions(true, true);

  const [machines, setMachines] = useState<Api.Textile.Machine[]>([]);
  const [orders, setOrders] = useState<Api.FactoryOrders.FactoryOrders[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState<"3d" | "2d">("2d");
  const [cameraView, setCameraView] = useState<CameraView>("overview");
  const [selectedNo, setSelectedNo] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailOpenRef = useRef(detailOpen);
  useEffect(() => {
    detailOpenRef.current = detailOpen;
  }, [detailOpen]);
  const [actionOpen, setActionOpen] = useState(false);
  const [actionMode, setActionMode] = useState<MachineActionMode>("start");
  const [orderFormVisible, setOrderFormVisible] = useState(false);
  const [orderFormType, setOrderFormType] =
    useState<OrderOperateType>("edit");
  const [orderFormData, setOrderFormData] =
    useState<Api.FactoryOrders.FactoryOrders | null>(null);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [orderTarget, setOrderTarget] = useState<{
    id: number;
    no: number;
    mode: "edit" | "create";
  } | null>(null);
  // iOS Safari 不支持 Fullscreen API 时的应用内全屏兜底
  const [immersive, setImmersive] = useState(false);

  const staffMap = useMemo(() => {
    const map = new Map<number, string>();
    staff.forEach((item) => {
      if (item.id) map.set(item.id, item.name);
    });
    return map;
  }, [staff]);

  const loadMachines = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setRefreshing(true);
    try {
      const { data, error } = await fetchMachineList();
      if (!error) {
        setMachines(unwrapList<Api.Textile.Machine>(data).rows);
      } else {
        Toast.error("机台数据加载失败，请确认后端已启动");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const { data, error } = await fetchGetFactoryOrderList({
        pageNum: 1,
        pageSize: 100,
        orderByColumn: "id",
        isAsc: "desc",
      } as any);
      if (!error) {
        setOrders(unwrapList<Api.FactoryOrders.FactoryOrders>(data).rows);
      }
    } catch {
      /* 订单列表只用于派单下拉，加载失败不阻塞机台监管 */
    }
  }, []);

  useEffect(() => {
    loadMachines();
    loadOrders();
  }, [loadMachines, loadOrders]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // 不支持 WebGL 的设备直接落到 2D，避免出现黑屏
    try {
      const canvas = document.createElement("canvas");
      const supported = Boolean(
        canvas.getContext("webgl2") || canvas.getContext("webgl")
      );
      if (!supported) setMode("2d");
    } catch {
      setMode("2d");
    }
  }, []);

  const stats = useMemo(() => machineStats(machines), [machines]);

  const selected = useMemo(
    () => machines.find((machine) => machine.machineNo === selectedNo) || null,
    [machines, selectedNo]
  );

  const closeDetail = () => {
    // 不能同时把 selectedNo 置空：MachineDetailSheet 在 machine=null 时会直接
    // return null，Semi 的退出动画还没开始组件就被卸载了。等抽屉退场结束后
    // 再清空选中态，期间如果重新打开机台则不清理。
    setDetailOpen(false);
    window.setTimeout(() => {
      if (!detailOpenRef.current) setSelectedNo(null);
    }, 360);
  };

  const handleSelectNo = (machineNo: number | null) => {
    if (machineNo) {
      setSelectedNo(machineNo);
      setDetailOpen(true);
    } else {
      closeDetail();
    }
  };

  const handleSelectMachine = (machine: Api.Textile.Machine) => {
    setSelectedNo(machine.machineNo);
    setDetailOpen(true);
  };

  const updateStatus = async (
    status: Api.Textile.MachineStatus,
    note?: string
  ) => {
    if (!selected?.id) return;
    const { error } = await fetchUpdateMachineStatus({
      id: selected.id,
      status,
      note: note || "",
    });
    if (error) {
      Toast.error("状态更新失败");
      return;
    }
    Toast.success(`机台已标记为${statusMeta(status).label}`);
    await loadMachines(true);
  };

  const handleStatus = (status: Api.Textile.MachineStatus) => {
    if (!selected) return;

    if (status === "idle") {
      Modal.confirm({
        title: `停机 · ${selected.machineNo} 号机`,
        content:
          "停机后会结束当前订单（订单本身不会被删除），机台保留已分配员工。确定继续吗？",
        okType: "danger",
        motion: false,
        onOk: () => updateStatus("idle"),
      });
      return;
    }

    if (status === "fault") {
      Modal.confirm({
        title: `标记故障 · ${selected.machineNo} 号机`,
        content: "标记故障后机台将停止计产，当前订单保留，维修完成后可恢复运行。",
        okType: "danger",
        motion: false,
        onOk: () => updateStatus("fault", "手动标记故障"),
      });
      return;
    }

    if (status === "maintenance") {
      Modal.confirm({
        title: `安排保养 · ${selected.machineNo} 号机`,
        content: "机台将进入保养中状态，当前订单保留，保养完成后可恢复运行。",
        motion: false,
        onOk: () => updateStatus("maintenance", "计划保养"),
      });
      return;
    }

    updateStatus(status);
  };

  const openAction = (nextMode: MachineActionMode) => {
    if (!selected) return;
    setActionMode(nextMode);
    setActionOpen(true);
  };

  const openEditCurrentOrder = async () => {
    if (!selected?.id || !selected.currentOrderId) return;
    let row =
      orders.find(
        (order) => Number(order.id) === Number(selected.currentOrderId)
      ) || null;

    if (!row) {
      const { data, error } = await fetchGetFactoryOrderDetail(
        selected.currentOrderId
      );
      if (error || !data) {
        Toast.error("读取当前订单失败，请稍后重试");
        return;
      }
      row = data as Api.FactoryOrders.FactoryOrders;
    }

    setOrderTarget({
      id: Number(selected.id),
      no: selected.machineNo,
      mode: "edit",
    });
    setOrderFormType("edit");
    setOrderFormData(row);
    setDetailOpen(false);
    setOrderFormVisible(true);
  };

  const openCreateOrder = () => {
    if (!selected?.id) return;
    setOrderTarget({
      id: Number(selected.id),
      no: selected.machineNo,
      mode: "create",
    });
    setDetailOpen(false);
    setCreateOrderOpen(true);
  };

  const closeCreateOrder = () => {
    setCreateOrderOpen(false);
    if (orderTarget) {
      setSelectedNo(orderTarget.no);
      setDetailOpen(true);
      setOrderTarget(null);
    }
  };

  const handlePickOrderSource = (
    source: Api.FactoryOrders.FactoryOrders | null
  ) => {
    setCreateOrderOpen(false);
    setOrderFormData(source);
    setOrderFormType(source ? "copy" : "add");
    setOrderFormVisible(true);
  };

  const closeOrderForm = () => {
    setOrderFormVisible(false);
    if (orderTarget) {
      setSelectedNo(orderTarget.no);
      setDetailOpen(true);
      setOrderTarget(null);
    }
  };

  const handleOrderSaved = (saved?: Api.FactoryOrders.FactoryOrders) => {
    const target = orderTarget;
    setOrderFormVisible(false);
    if (!target) return;

    void (async () => {
      try {
        if (!saved?.id) {
          Toast.error("订单已保存，但没有返回订单 ID，无法自动派发");
          await loadOrders();
          return;
        }
        const { error } = await fetchAssignMachineOrder({
          id: target.id,
          orderId: Number(saved.id),
        });
        if (error) {
          Toast.error(
            `订单已保存，但派发到机台失败：${error.message || "请稍后重试"}`
          );
        } else {
          Toast.success(
            target.mode === "edit"
              ? "当前订单已更新"
              : `新订单已创建并派发到 ${target.no} 号机`
          );
        }
        await loadOrders();
        await loadMachines(true);
        setSelectedNo(target.no);
        setDetailOpen(true);
      } finally {
        setOrderTarget(null);
      }
    })();
  };

  const toggleFullscreen = async () => {
    if (immersive) {
      setImmersive(false);
      return;
    }
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
      return;
    }

    const el = pageRef.current;
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
    } catch {
      // iOS Safari 会在这里抛错，降级为应用内全屏
    }
    setImmersive(true);
  };

  return (
    <div className={`mc-page ${immersive ? "is-immersive" : ""}`} ref={pageRef}>
      <header className="mc-head">
        <div className="mc-head__row">
          <div className="mc-head__title">
            <div className="mc-head__mark">
              <IconServer />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1>
                机器监管
                <span className="mc-live">
                  <i />
                  LIVE
                </span>
              </h1>
              <p>
                37 台机台 · 234 锭 × 13 / 216 锭 × 18 / 320 锭 × 6 ·
                点击机台开机、派单与分配员工
              </p>
            </div>
          </div>

          <div className="mc-head__actions">
            <div className="mc-seg" role="tablist" aria-label="视图切换">
              <button
                type="button"
                className={mode === "3d" ? "is-active" : ""}
                onClick={() => setMode("3d")}
              >
                <IconLayers />
                3D
              </button>
              <button
                type="button"
                className={mode === "2d" ? "is-active" : ""}
                onClick={() => setMode("2d")}
              >
                <IconGridView />
                2D
              </button>
            </div>
            <button
              type="button"
              className="mc-icon-btn mc-refresh-btn"
              onClick={() => loadMachines(true)}
              aria-label="刷新机台"
              aria-busy={refreshing}
              title="刷新机台状态"
            >
              <IconRefresh />
            </button>
            <OrientationButton compact className="mc-orientation-btn" />
            <button
              type="button"
              className="mc-icon-btn"
              onClick={toggleFullscreen}
              aria-label={immersive ? "退出全屏" : "全屏"}
              title={immersive ? "退出全屏" : "全屏"}
            >
              <IconMaximize />
            </button>
          </div>
        </div>
      </header>

      <div className="mc-stats">
        <div className="mc-stat" style={{ ["--stat-color" as any]: "#22d3ee" }}>
          <span className="mc-stat__dot">
            <IconServer />
          </span>
          <div>
            <strong>{stats.total || 37}</strong>
            <span>机台总数</span>
          </div>
        </div>
        {(
          ["running", "fault", "idle", "maintenance"] as Array<
            keyof typeof MACHINE_STATUS_META
          >
        ).map((key) => {
          const meta = MACHINE_STATUS_META[key];
          return (
            <div
              key={key}
              className="mc-stat"
              style={{ ["--stat-color" as any]: meta.color }}
            >
              <span className="mc-stat__dot" style={{ background: meta.soft }}>
                <i
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: meta.color,
                    boxShadow: `0 0 8px ${meta.color}`,
                  }}
                />
              </span>
              <div>
                <strong>{stats[key]}</strong>
                <span>{meta.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mc-stage">
        {mode === "3d" ? (
          <Machine3D
            machines={machines}
            selectedNo={selectedNo}
            view={cameraView}
            onSelect={handleSelectNo}
            isMobile={isMobile}
          />
        ) : (
          <Machine2D
            machines={machines}
            staffMap={staffMap}
            selectedNo={selectedNo}
            onSelect={handleSelectMachine}
          />
        )}

        {mode === "3d" && (
          <>
            <div className="mc3d__hint">
              拖动旋转 · 双指缩放 · 点击机台查看 / 开机
            </div>
            <div className="mc3d__cameras">
              {(
                [
                  ["overview", "全景"],
                  ["top", "俯视"],
                  ["front", "正视"],
                  ["side", "侧视"],
                ] as Array<[CameraView, string]>
              ).map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  className={cameraView === view ? "is-active" : ""}
                  onClick={() => {
                    setCameraView(view);
                    // 同一视角再次点击时也重新回正
                    if (cameraView === view) {
                      setCameraView("overview");
                      window.setTimeout(() => setCameraView(view), 20);
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {mode === "3d" && (
          <div className="mc-legend">
            {Object.entries(MACHINE_STATUS_META).map(([key, meta]) => (
              <span key={key}>
                <i style={{ ["--legend-color" as any]: meta.color }} />
                {meta.label}
              </span>
            ))}
          </div>
        )}
        {loading && !machines.length && (
          <div className="mc-stage__loading">正在连接车间数据…</div>
        )}

        {!loading && !machines.length && (
          <div className="mc-stage__loading" style={{ pointerEvents: "auto" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ marginBottom: 10 }}>暂时没有机台数据</div>
              <button
                type="button"
                className="mc-icon-btn"
                style={{ width: 92, height: 34, fontSize: 11 }}
                onClick={() => loadMachines()}
              >
                重新加载
              </button>
            </div>
          </div>
        )}
      </div>

      <MachineDetailSheet
        visible={detailOpen && Boolean(selected)}
        machine={selected}
        staffMap={staffMap}
        isMobile={isMobile}
        onClose={closeDetail}
        onAction={openAction}
        onStatus={handleStatus}
        onOpenOrder={(orderId) => navigate(`/factory-orders/${orderId}`)}
        onEditOrder={() => void openEditCurrentOrder()}
        onCreateOrder={openCreateOrder}
      />

      <StartMachineModal
        visible={actionOpen && Boolean(selected)}
        mode={actionMode}
        machine={selected}
        staff={staff}
        orders={orders}
        isMobile={isMobile}
        onCancel={() => setActionOpen(false)}
        onSaved={() => loadMachines(true)}
      />

      <CreateMachineOrderModal
        visible={createOrderOpen && Boolean(selected)}
        machine={selected}
        orders={orders}
        isMobile={isMobile}
        onCancel={closeCreateOrder}
        onPick={handlePickOrderSource}
      />

      <OrderForm
        visible={orderFormVisible}
        operateType={orderFormType}
        rowData={orderFormData}
        staff={staff}
        isMobile={isMobile}
        onCancel={closeOrderForm}
        onConfirm={() => {}}
        onSaved={handleOrderSaved}
      />
    </div>
  );
}
