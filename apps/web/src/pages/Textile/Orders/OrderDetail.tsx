import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Image,
  ImagePreview,
  Space,
  Spin,
  Tag,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import { IconArrowLeft, IconCopy, IconDownload } from "@douyinfe/semi-icons";
import { useNavigate, useParams } from "react-router-dom";
import { fetchGetFactoryOrderDetail } from "@/api/Order";
import useStaffOptions from "@/hooks/useStaffOptions";
import { parseEmployeeIds } from "@/utils/textile";
import { exportOrdersToExcel } from "./export";
import OrderForm from "./modules/OrderForm";
import type { OrderOperateType } from "./modules/OrderForm";
import useIsMobile from "@/hooks/useIsMobile";

const { Text, Title } = Typography;

const MODEL_LABEL: Record<string, string> = {
  "216": "216 机型",
  "234": "234 机型",
  "320": "320 机型",
};

function display(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function orderStatus(order: Api.FactoryOrders.FactoryOrders): {
  label: string;
  color: "green" | "blue" | "orange";
} {
  if (order.endTime) return { label: "已完成", color: "green" };
  if (order.startTime) return { label: "生产中", color: "blue" };
  return { label: "待上机", color: "orange" };
}

export default function OrderDetail() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { staff } = useStaffOptions();
  const [order, setOrder] = useState<Api.FactoryOrders.FactoryOrders | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [operateType, setOperateType] = useState<OrderOperateType>("copy");

  const load = async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: requestError } = await fetchGetFactoryOrderDetail(orderId);
      if (requestError) throw requestError;
      setOrder(data as Api.FactoryOrders.FactoryOrders);
    } catch {
      setError("获取订单详情失败，请返回列表重试");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const staffNameMap = useMemo(() => {
    const map = new Map<number, string>();
    staff.forEach((item) => {
      if (item.id) map.set(item.id, item.name);
    });
    return map;
  }, [staff]);

  const workers = useMemo(() => {
    return parseEmployeeIds(order?.employeeIds)
      .map((id) => staffNameMap.get(id))
      .filter(Boolean) as string[];
  }, [order?.employeeIds, staffNameMap]);

  const images = useMemo(() => {
    if (!order?.images) return [];
    return String(order.images)
      .split("转接-转接")
      .map((item) => {
        try {
          return JSON.parse(item);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }, [order?.images]);

  const handleExport = async () => {
    if (!order) return;
    try {
      const result = await exportOrdersToExcel(
        [order],
        staffNameMap,
        "单条订单"
      );
      Toast.success(`已导出 ${result.filename}`);
    } catch (e: any) {
      Toast.error(e?.message || "导出失败");
    }
  };

  if (loading) {
    return (
      <Card bodyStyle={{ padding: 32 }}>
        <div style={{ textAlign: "center" }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>
            <Text type="tertiary">正在加载订单详情…</Text>
          </div>
        </div>
      </Card>
    );
  }

  if (error || !order) {
    return (
      <Card bodyStyle={{ padding: 32 }}>
        <Empty title="订单不存在" description={error || "请返回列表重试"}>
          <Button onClick={() => navigate(-1)}>返回列表</Button>
        </Empty>
      </Card>
    );
  }

  const status = orderStatus(order);
  const modelLabel =
    MODEL_LABEL[String(order.model)] ||
    (order.model ? `${order.model} 机型` : "未指定机型");

  const sections: Array<{
    title: string;
    items: Array<[string, React.ReactNode, boolean?]>;
  }> = [
    {
      title: "订单基础信息",
      items: [
        ["原料总数", display(order.totalCount)],
        ["机型", modelLabel],
        ["规格", display(order.specification)],
        ["批号", display(order.batchNo)],
        ["纬纱重量", display(order.weftWeight)],
      ],
    },
    {
      title: "工艺参数",
      items: [
        ["经纱个数", display(order.warpCount)],
        ["经纱克重", display(order.warpWeight)],
        ["经纱付数", display(order.warpSets)],
        ["单经开机消耗天数", display(order.startupDays)],
        ["捻向", (order.twistDirection || "").toUpperCase() || "—"],
        ["锭速", display(order.spindleSpeed)],
        ["捻度", display(order.twist)],
        ["拉比", display(order.drawRatio)],
        ["氨纶纤度", display(order.spandexDenier)],
        ["锦纶纤度", display(order.nylonDenier)],
      ],
    },
    {
      title: "原料明细",
      items: [
        ["锦纶批号", display(order.nylonBatchNo)],
        ["锦纶纸管颜色", display(order.nylonTubeColor)],
        ["锦纶捻向", display(order.nylonTwistDirection)],
        ["氨纶批号", display(order.spandexBatchNo)],
        ["氨纶纸管颜色", display(order.spandexTubeColor)],
        ["铝管尺寸", display(order.aluminumTubeSize)],
        ["导丝器位置", display(order.guidePosition)],
        ["成品纸管颜色", display(order.finishedTubeColor)],
      ],
    },
    {
      title: "齿轮组合",
      items: [
        ["A1", display(order.a1)],
        ["A2", display(order.a2)],
        ["A3", display(order.a3)],
        ["A4", display(order.a4)],
        ["B1", display(order.b1)],
        ["B2", display(order.b2)],
        ["B3", display(order.b3)],
        ["B4", display(order.b4)],
        ["C1", display(order.c1)],
        ["C2", display(order.c2)],
        ["C3", display(order.c3)],
        ["C4", display(order.c4)],
      ],
    },
    {
      title: "系统计算值",
      items: [
        ["综合纤度", display(order.comprehensiveDenier), true],
        ["出线速度", display(order.outputSpeed), true],
        ["台日产量", display(order.dailyOutput), true],
        ["台月产量", display(order.monthlyOutput), true],
        ["落筒计长器", display(order.downTubeCounter), true],
        ["设定计时器", display(order.setTimer), true],
        ["喂入罗拉(i)", display(order.feedRoller), true],
        ["捻度(i)", display(order.twistI), true],
        ["卷取(i)", display(order.windingI), true],
        ["单付经纱消耗时间", display(order.singleSetTime)],
        ["多付经纱消耗时间", display(order.multiSetTime)],
        ["标准长度", display(order.standardLength)],
        ["重量换算", display(order.weightConversion)],
        ["时间天数(分)", display(order.timeDays)],
        ["时间月数", display(order.timeMonths)],
      ],
    },
    {
      title: "时间与人员",
      items: [
        ["上机时间", display(order.startTime)],
        ["预计下机时间", display(order.expectedEndTime), true],
        ["实际下机时间", display(order.endTime)],
        ["分配员工", workers.length ? workers.join("、") : "未分配"],
        ["创建时间", display(order.createTime)],
        ["更新时间", display(order.updateTime)],
      ],
    },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div>
          <Button
            icon={<IconArrowLeft />}
            onClick={() => navigate(-1)}
            style={{ marginBottom: 8 }}
          >
            返回
          </Button>
          <Title
            heading={5}
            ellipsis={{ showTooltip: true, rows: 2 }}
            style={{ margin: 0 }}
          >
            {order.orderNo}
          </Title>
          <Space spacing={6} style={{ marginTop: 8 }}>
            <Tag>{modelLabel}</Tag>
            <Tag color={status.color}>{status.label}</Tag>
            <Tag>ID {order.id}</Tag>
          </Space>
        </div>
        <Space wrap>
          <Button
            icon={<IconCopy />}
            onClick={() => {
              setOperateType("copy");
              setFormVisible(true);
            }}
          >
            复制
          </Button>
          <Button icon={<IconDownload />} onClick={handleExport}>
            导出
          </Button>
          <Button
            type="primary"
            onClick={() => {
              setOperateType("edit");
              setFormVisible(true);
            }}
          >
            编辑
          </Button>
        </Space>
      </div>

      {sections.map((section) => (
        <Card
          key={section.title}
          title={section.title}
          style={{ marginBottom: 16 }}
          bodyStyle={{ padding: 16 }}
        >
          <Descriptions
            data={section.items.map(([label, value, strong]) => ({
              key: label,
              value: strong ? <Text strong>{value}</Text> : value,
            }))}
            column={isMobile ? 1 : 2}
          />
        </Card>
      ))}

      <Card title="备注" style={{ marginBottom: 16 }} bodyStyle={{ padding: 16 }}>
        <Text style={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>
          {order.remark || "—"}
        </Text>
      </Card>

      {images.length > 0 && (
        <Card
          title={`订单图片（${images.length} 张）`}
          style={{ marginBottom: 16 }}
          bodyStyle={{ padding: 16 }}
        >
          <ImagePreview className="tx-detail-images">
            {images.map((image: any, index: number) => (
              <Image
                key={image.uid || index}
                src={image.url}
                width={96}
                height={96}
                alt={`订单图片 ${index + 1}`}
                imgStyle={{ objectFit: "cover" }}
              />
            ))}
          </ImagePreview>
        </Card>
      )}

      <OrderForm
        visible={formVisible}
        operateType={operateType}
        rowData={order}
        staff={staff}
        isMobile={isMobile}
        onCancel={() => setFormVisible(false)}
        onConfirm={() => {
          setFormVisible(false);
          if (operateType === "copy") {
            navigate("/factory-orders");
          } else {
            load();
          }
        }}
      />
    </div>
  );
}
