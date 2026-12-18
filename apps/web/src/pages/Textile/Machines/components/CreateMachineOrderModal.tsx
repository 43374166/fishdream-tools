import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Empty,
  Modal,
  Select,
  Tag,
  Typography,
} from "@douyinfe/semi-ui";
import { fetchGetFactoryOrderDetail } from "@/api/Order";

const { Text } = Typography;
const AnySelect = Select as any;

type Props = {
  visible: boolean;
  machine: Api.Textile.Machine | null;
  orders: Api.FactoryOrders.FactoryOrders[];
  isMobile: boolean;
  onCancel: () => void;
  onPick: (source: Api.FactoryOrders.FactoryOrders | null) => void;
};

const BLANK = "__blank__";

/**
 * 为机台创建新订单前的“复制来源”选择。
 *
 * 默认选中当前运行订单；也可以从历史订单里挑一个作为模板；
 * 没有当前订单时提供“空白新订单”，保证闲置机台也能直接建单。
 */
export default function CreateMachineOrderModal({
  visible,
  machine,
  orders,
  isMobile,
  onCancel,
  onPick,
}: Props) {
  const [currentOrder, setCurrentOrder] =
    useState<Api.FactoryOrders.FactoryOrders | null>(null);
  const [sourceId, setSourceId] = useState<number | string>(BLANK);
  const [loadingCurrent, setLoadingCurrent] = useState(false);

  useEffect(() => {
    if (!visible || !machine) return;
    let alive = true;
    setCurrentOrder(null);
    setSourceId(machine.currentOrderId ? Number(machine.currentOrderId) : BLANK);

    const findLocal = orders.find(
      (order) => Number(order.id) === Number(machine.currentOrderId)
    );
    if (findLocal) {
      setCurrentOrder(findLocal);
      setSourceId(Number(findLocal.id));
      return;
    }
    if (!machine.currentOrderId) return;

    setLoadingCurrent(true);
    fetchGetFactoryOrderDetail(machine.currentOrderId)
      .then(({ data, error }) => {
        if (!alive) return;
        if (!error && data) {
          setCurrentOrder(data as Api.FactoryOrders.FactoryOrders);
          setSourceId(Number((data as Api.FactoryOrders.FactoryOrders).id));
        }
      })
      .finally(() => {
        if (alive) setLoadingCurrent(false);
      });

    return () => {
      alive = false;
    };
    // orders 只用于初始查找，不参与依赖，避免翻页时重置当前选择
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, machine?.id, machine?.currentOrderId]);

  const options = useMemo(() => {
    const list: Api.FactoryOrders.FactoryOrders[] = [];
    const seen = new Set<number>();
    [currentOrder, ...orders].forEach((order) => {
      if (!order || order.id == null) return;
      const id = Number(order.id);
      if (seen.has(id)) return;
      seen.add(id);
      list.push(order);
    });

    return [
      ...list.map((order) => ({
        value: Number(order.id),
        label:
          Number(order.id) === Number(machine?.currentOrderId)
            ? `当前订单 · ${order.orderNo || "未命名"}`
            : order.orderNo || `订单 #${order.id}`,
      })),
      { value: BLANK, label: "空白新订单（不复制）" },
    ];
  }, [currentOrder, orders, machine?.currentOrderId]);

  const selectedOrder = useMemo(() => {
    if (sourceId === BLANK) return null;
    return (
      [currentOrder, ...orders].find(
        (order) => order && Number(order.id) === Number(sourceId)
      ) || null
    );
  }, [sourceId, currentOrder, orders]);

  const handleNext = () => {
    if (sourceId !== BLANK && !selectedOrder) return;
    onPick(selectedOrder);
  };

  return (
    <Modal
      visible={visible}
      title={machine ? `为 ${machine.machineNo} 号机创建新订单` : "创建新订单"}
      footer={null}
      width={isMobile ? "94vw" : 540}
      centered
      onCancel={onCancel}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Text type="tertiary">
          新订单会创建后自动派发到当前机台。默认复制当前运行订单，也可以选择其他订单作为模板。
        </Text>

        <div>
          <Text type="tertiary" size="small">
            复制来源
          </Text>
          <AnySelect
            value={sourceId}
            onChange={(value: any) => setSourceId(value ?? BLANK)}
            style={{ width: "100%" }}
            optionList={options}
            filter
            placeholder={loadingCurrent ? "正在读取当前订单…" : "请选择复制来源"}
          />
        </div>

        {selectedOrder ? (
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: "var(--semi-color-fill-0)",
              border: "1px solid var(--semi-color-border)",
            }}
          >
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Tag color="blue">{selectedOrder.model ? `${selectedOrder.model} 锭` : "未指定机型"}</Tag>
              {selectedOrder.id === machine?.currentOrderId && (
                <Tag color="green">当前订单</Tag>
              )}
              {selectedOrder.endTime && <Tag>已完成</Tag>}
            </div>
            <Text strong style={{ display: "block", marginTop: 8 }}>
              {selectedOrder.orderNo || "未命名订单"}
            </Text>
            <Text type="tertiary" size="small">
              规格：{selectedOrder.specification || "—"} · 批号：
              {selectedOrder.batchNo || "—"}
            </Text>
          </div>
        ) : (
          <Empty
            title="空白订单"
            description="不复制任何订单，创建后手动填写工艺信息"
            style={{ padding: "12px 0" }}
          />
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 4,
          }}
        >
          <Button onClick={onCancel}>取消</Button>
          <Button
            type="primary"
            onClick={handleNext}
            disabled={sourceId !== BLANK && !selectedOrder}
          >
            {sourceId === BLANK ? "创建空白订单" : "复制并创建"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
