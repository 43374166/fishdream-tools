import React, { useMemo } from "react";
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Space,
  Tag,
  Typography,
} from "@douyinfe/semi-ui";
import { parseEmployeeIds } from "@/utils/textile";

const { Text } = Typography;

type Props = {
  order: Api.FactoryOrders.FactoryOrders;
  index: number;
  staffNames: Map<number, string>;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onOpen: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
};

function statusOf(order: Api.FactoryOrders.FactoryOrders): {
  label: string;
  color: "green" | "blue" | "orange";
} {
  if (order.endTime) return { label: "已完成", color: "green" };
  if (order.startTime) return { label: "生产中", color: "blue" };
  return { label: "待上机", color: "orange" };
}

function formatDate(value?: string) {
  if (!value) return "—";
  return value.slice(0, 16);
}

/** 手机端订单卡片：普通 Semi Card，不再使用自定义渐变/徽章样式 */
export default function OrderCard({
  order,
  index,
  staffNames,
  selected,
  onSelect,
  onOpen,
  onEdit,
  onCopy,
  onDelete,
}: Props) {
  const status = statusOf(order);

  const workers = useMemo(() => {
    return parseEmployeeIds(order.employeeIds)
      .map((id) => staffNames.get(id))
      .filter(Boolean) as string[];
  }, [order.employeeIds, staffNames]);

  return (
    <Card
      style={{
        marginBottom: 12,
        border: selected ? "1px solid var(--semi-color-primary)" : undefined,
      }}
      bodyStyle={{ padding: 14 }}
    >
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <Checkbox
          checked={selected}
          onChange={(event) => onSelect(Boolean(event.target.checked))}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <Text
              strong
              ellipsis={{ showTooltip: true }}
              style={{ flex: 1, minWidth: 0 }}
            >
              {order.orderNo || "未命名订单"}
            </Text>
            <Tag color={status.color}>{status.label}</Tag>
          </div>
          <Space spacing={6} style={{ marginTop: 6 }}>
            <Tag>{order.model ? `${order.model} 机型` : "未指定机型"}</Tag>
            <Text type="tertiary" size="small">
              #{index}
            </Text>
          </Space>
        </div>
      </div>

      <Divider margin="12px" />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "8px 16px",
        }}
      >
        {[
          ["上机时间", formatDate(order.startTime)],
          ["预计下机", formatDate(order.expectedEndTime)],
          ["规格", order.specification || "—"],
          ["批号", order.batchNo || "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <Text type="tertiary" size="small">
              {label}
            </Text>
            <div>
              <Text ellipsis={{ showTooltip: true }}>{value}</Text>
            </div>
          </div>
        ))}
      </div>

      <Divider margin="12px" />

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <Text type="tertiary" size="small">
          {workers.length ? `员工：${workers.join("、")}` : "未分配员工"}
        </Text>
        <Space spacing={6}>
          <Button size="small" onClick={onEdit}>
            编辑
          </Button>
          <Button size="small" onClick={onCopy}>
            复制
          </Button>
          <Button
            size="small"
            type="danger"
            theme="borderless"
            onClick={onDelete}
          >
            删除
          </Button>
          <Button size="small" type="primary" onClick={onOpen}>
            详情
          </Button>
        </Space>
      </div>
    </Card>
  );
}
