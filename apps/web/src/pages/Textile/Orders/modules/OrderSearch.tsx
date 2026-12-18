import React, { useEffect, useState } from "react";
import {
  Button,
  Card,
  DatePicker,
  Input,
  Select,
  Space,
  Typography,
} from "@douyinfe/semi-ui";
import { IconSearch } from "@douyinfe/semi-icons";

const { Text } = Typography;

type SearchValue = {
  orderNo?: string;
  model?: string | number;
  startTime?: string;
  endTime?: string;
};

type Props = {
  value: SearchValue;
  isMobile?: boolean;
  onSearch: (value: SearchValue) => void;
  onReset: () => void;
};

const MODEL_OPTIONS = [
  { value: 216, label: "216 机型" },
  { value: 234, label: "234 机型" },
  { value: 320, label: "320 机型" },
];

const AnySelect = Select as any;

function toDateText(date?: Date) {
  if (!date) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 普通后台筛选条：订单编号 + 机型 + 上机日期范围 */
export default function OrderSearch({
  value,
  isMobile,
  onSearch,
  onReset,
}: Props) {
  const [orderNo, setOrderNo] = useState(value.orderNo || "");
  const [model, setModel] = useState<string | number>(value.model ?? "");
  const [startTime, setStartTime] = useState<Date | undefined>(
    value.startTime ? new Date(value.startTime) : undefined
  );
  const [endTime, setEndTime] = useState<Date | undefined>(
    value.endTime ? new Date(value.endTime) : undefined
  );

  useEffect(() => {
    setOrderNo(value.orderNo || "");
    setModel(value.model ?? "");
    setStartTime(value.startTime ? new Date(value.startTime) : undefined);
    setEndTime(value.endTime ? new Date(value.endTime) : undefined);
  }, [value.orderNo, value.model, value.startTime, value.endTime]);

  const submit = () => {
    onSearch({
      orderNo: orderNo.trim(),
      model: model === "" ? "" : model,
      startTime: toDateText(startTime),
      endTime: toDateText(endTime),
    });
  };

  const reset = () => {
    setOrderNo("");
    setModel("");
    setStartTime(undefined);
    setEndTime(undefined);
    onReset();
  };

  return (
    <Card title="工厂订单" bodyStyle={{ padding: 16 }} style={{ marginBottom: 16 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "flex-end",
        }}
      >
        <div style={{ width: isMobile ? "100%" : 240 }}>
          <Text type="tertiary" size="small">
            订单编号
          </Text>
          <Input
            value={orderNo}
            onChange={setOrderNo}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            prefix={<IconSearch />}
            placeholder="请输入订单编号"
            showClear
          />
        </div>

        <div style={{ width: isMobile ? "calc(50% - 6px)" : 160 }}>
          <Text type="tertiary" size="small">
            机型
          </Text>
          <AnySelect
            value={model === "" ? undefined : Number(model)}
            onChange={(next: any) =>
              setModel(next === undefined || next === null ? "" : Number(next))
            }
            placeholder="全部机型"
            showClear
            style={{ width: "100%" }}
            optionList={MODEL_OPTIONS}
          />
        </div>

        <div style={{ width: isMobile ? "calc(50% - 6px)" : 170 }}>
          <Text type="tertiary" size="small">
            上机开始日期
          </Text>
          <DatePicker
            type="date"
            format="yyyy-MM-dd"
            value={startTime}
            onChange={(date) => setStartTime(date as Date | undefined)}
            placeholder="请选择"
            style={{ width: "100%" }}
          />
        </div>

        <div style={{ width: isMobile ? "calc(50% - 6px)" : 170 }}>
          <Text type="tertiary" size="small">
            上机结束日期
          </Text>
          <DatePicker
            type="date"
            format="yyyy-MM-dd"
            value={endTime}
            onChange={(date) => setEndTime(date as Date | undefined)}
            placeholder="请选择"
            style={{ width: "100%" }}
          />
        </div>

        <Space>
          <Button type="primary" onClick={submit}>
            查询
          </Button>
          <Button onClick={reset}>重置</Button>
        </Space>
      </div>
    </Card>
  );
}
