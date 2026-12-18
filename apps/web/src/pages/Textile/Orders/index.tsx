import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Button,
  Card,
  Dropdown,
  Empty,
  Image,
  ImagePreview,
  Modal,
  Pagination,
  Space,
  Spin,
  Table,
  Tag,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import {
  IconDelete,
  IconDownload,
  IconMore,
  IconPlus,
  IconRefresh,
} from "@douyinfe/semi-icons";
import { useNavigate } from "react-router-dom";
import {
  fetchDeleteFactoryOrder,
  fetchGetFactoryOrderList,
} from "@/api/Order";
import useIsMobile from "@/hooks/useIsMobile";
import useStaffOptions from "@/hooks/useStaffOptions";
import {
  parseEmployeeIds,
  unwrapList,
} from "@/utils/textile";
import OrderSearch from "./modules/OrderSearch";
import OrderCard from "./modules/OrderCard";
import OrderForm from "./modules/OrderForm";
import ExportDialog from "./modules/ExportDialog";
import type { OrderOperateType } from "./modules/OrderForm";
import {
  downloadOrderTemplate,
  exportOrdersToExcel,
} from "./export";

type Query = {
  pageNum: number;
  pageSize: number;
  orderNo: string;
  model: string;
  startTime: string;
  endTime: string;
  orderByColumn: "id";
  isAsc: "desc";
};

const INITIAL_QUERY: Query = {
  pageNum: 1,
  pageSize: 10,
  orderNo: "",
  model: "",
  startTime: "",
  endTime: "",
  orderByColumn: "id",
  isAsc: "desc",
};

const MODEL_LABEL: Record<string, string> = {
  "216": "216 机型",
  "234": "234 机型",
  "320": "320 机型",
};

const { Text } = Typography;

function imageList(raw?: string | null) {
  if (!raw) return [];
  return String(raw)
    .split("转接-转接")
    .map((item) => {
      try {
        return JSON.parse(item);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export default function FactoryOrdersPage() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const { staff } = useStaffOptions(true, true);
  const [query, setQuery] = useState<Query>(INITIAL_QUERY);
  const [data, setData] = useState<Api.FactoryOrders.FactoryOrders[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Array<string | number>>([]);
  const [formVisible, setFormVisible] = useState(false);
  const [operateType, setOperateType] = useState<OrderOperateType>("add");
  const [rowData, setRowData] = useState<Api.FactoryOrders.FactoryOrders | null>(null);
  const [exportVisible, setExportVisible] = useState(false);
  const [exporting, setExporting] = useState(false);

  const staffMap = useMemo(() => {
    const map = new Map<number, string>();
    staff.forEach((item) => {
      if (item.id) map.set(item.id, item.name);
    });
    return map;
  }, [staff]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: response, error } = await fetchGetFactoryOrderList(
        query as any
      );
      if (error) {
        Toast.error("加载订单失败，请检查网络或稍后重试");
        return;
      }
      const list = unwrapList<Api.FactoryOrders.FactoryOrders>(response);
      setData(list.rows);
      setTotal(list.total);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setSelected([]);
  }, [query.pageNum, query.pageSize, query.orderNo, query.model, query.startTime, query.endTime]);

  const handleSearch = (value: {
    orderNo?: string;
    model?: string | number;
    startTime?: string;
    endTime?: string;
  }) => {
    setQuery((prev) => ({
      ...prev,
      pageNum: 1,
      orderNo: value.orderNo || "",
      model: value.model === undefined || value.model === null ? "" : String(value.model),
      startTime: value.startTime || "",
      endTime: value.endTime || "",
    }));
  };

  const handleReset = () => setQuery({ ...INITIAL_QUERY });

  const openAdd = () => {
    setOperateType("add");
    setRowData(null);
    setFormVisible(true);
  };

  const openEdit = (row: Api.FactoryOrders.FactoryOrders) => {
    setOperateType("edit");
    setRowData(row);
    setFormVisible(true);
  };

  const openCopy = (row: Api.FactoryOrders.FactoryOrders) => {
    setOperateType("copy");
    setRowData(row);
    setFormVisible(true);
  };

  const handleDelete = (row: Api.FactoryOrders.FactoryOrders) => {
    Modal.confirm({
      title: "删除订单",
      content: `确定删除「${row.orderNo || row.id}」吗？删除后不可恢复。`,
      okType: "danger",
      motion: false,
      onOk: async () => {
        if (row.id == null) return;
        const { error } = await fetchDeleteFactoryOrder(row.id);
        if (error) {
          Toast.error("删除失败");
          throw error;
        }
        Toast.success("订单已删除");
        setSelected((prev) => prev.filter((key) => Number(key) !== Number(row.id)));
        await load();
      },
    });
  };

  const selectedOrders = useMemo(
    () =>
      data.filter((row) =>
        selected.some((key) => Number(key) === Number(row.id))
      ),
    [data, selected]
  );

  const fetchAllFiltered = useCallback(async () => {
    const pageSize = 100;
    let pageNum = 1;
    let all: Api.FactoryOrders.FactoryOrders[] = [];
    let allTotal = 0;

    // 后端 pageSize 上限为 100，这里按总页数循环取全量
    for (let i = 0; i < 100; i += 1) {
      const { data: response, error } = await fetchGetFactoryOrderList({
        ...query,
        pageNum,
        pageSize,
      } as any);
      if (error) throw error;
      const list = unwrapList<Api.FactoryOrders.FactoryOrders>(response);
      allTotal = list.total;
      all = all.concat(list.rows);
      if (all.length >= allTotal || list.rows.length === 0) break;
      pageNum += 1;
    }
    return all;
  }, [query]);

  const handleExport = async (scope: "all" | "selected") => {
    setExporting(true);
    try {
      const orders =
        scope === "selected" ? selectedOrders : await fetchAllFiltered();
      if (!orders.length) {
        Toast.warning("当前条件下没有可导出的订单");
        return;
      }
      const result = await exportOrdersToExcel(
        orders,
        staffMap,
        scope === "selected" ? "选中订单" : "筛选结果"
      );
      Toast.success(`已导出 ${result.count} 条订单`);
      setExportVisible(false);
    } catch (error: any) {
      Toast.error(error?.message || "导出失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadOrderTemplate();
      Toast.success("模板已下载，可用 Excel 直接打开");
    } catch (error: any) {
      Toast.error(error?.message || "模板下载失败");
    }
  };

  const toggleSelect = (id: number | undefined, checked: boolean) => {
    if (!id) return;
    setSelected((prev) =>
      checked ? [...prev, id] : prev.filter((key) => Number(key) !== Number(id))
    );
  };

  const columns = useMemo(() => {
    const people = (order: Api.FactoryOrders.FactoryOrders) =>
      parseEmployeeIds(order.employeeIds)
        .map((id) => staffMap.get(id))
        .filter(Boolean)
        .join("、");

    return [
      {
        title: "序号",
        key: "index",
        width: 64,
        align: "center" as const,
        render: (_v: any, _r: any, index: number) =>
          (query.pageNum - 1) * query.pageSize + index + 1,
      },
      {
        title: "订单编号",
        key: "orderNo",
        dataIndex: "orderNo",
        width: 210,
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 190 }}>
            {text}
          </Text>
        ),
      },
      {
        title: "机型",
        key: "model",
        dataIndex: "model",
        width: 92,
        align: "center" as const,
        render: (value: number) => MODEL_LABEL[String(value)] || (value ? `${value}` : "—"),
      },
      {
        title: "状态",
        key: "status",
        width: 90,
        align: "center" as const,
        render: (_v: any, row: Api.FactoryOrders.FactoryOrders) => {
          if (row.endTime) return <Tag color="green">已完成</Tag>;
          if (row.startTime) return <Tag color="blue">生产中</Tag>;
          return <Tag color="orange">待上机</Tag>;
        },
      },
      { title: "上机时间", key: "startTime", dataIndex: "startTime", width: 158 },
      { title: "预计下机时间", key: "expectedEndTime", dataIndex: "expectedEndTime", width: 158 },
      { title: "实际下机时间", key: "endTime", dataIndex: "endTime", width: 158 },
      { title: "台日产量", key: "dailyOutput", dataIndex: "dailyOutput", width: 100, align: "center" as const },
      { title: "台月产量", key: "monthlyOutput", dataIndex: "monthlyOutput", width: 100, align: "center" as const },
      { title: "单付经纱消耗时间", key: "singleSetTime", dataIndex: "singleSetTime", width: 150, align: "center" as const },
      { title: "单经开机消耗天数", key: "startupDays", dataIndex: "startupDays", width: 150, align: "center" as const },
      { title: "多付经纱消耗时间", key: "multiSetTime", dataIndex: "multiSetTime", width: 150, align: "center" as const },
      { title: "规格", key: "specification", dataIndex: "specification", width: 140 },
      { title: "批号", key: "batchNo", dataIndex: "batchNo", width: 140 },
      { title: "捻向", key: "twistDirection", dataIndex: "twistDirection", width: 70, align: "center" as const },
      { title: "锭速", key: "spindleSpeed", dataIndex: "spindleSpeed", width: 80, align: "center" as const },
      { title: "捻度", key: "twist", dataIndex: "twist", width: 80, align: "center" as const },
      { title: "拉比", key: "drawRatio", dataIndex: "drawRatio", width: 70, align: "center" as const },
      { title: "喂入罗拉(i)", key: "feedRoller", dataIndex: "feedRoller", width: 110, align: "center" as const },
      { title: "捻度(i)", key: "twistI", dataIndex: "twistI", width: 90, align: "center" as const },
      { title: "卷取(i)", key: "windingI", dataIndex: "windingI", width: 90, align: "center" as const },
      { title: "氨纶纤度", key: "spandexDenier", dataIndex: "spandexDenier", width: 90, align: "center" as const },
      { title: "锦纶纤度", key: "nylonDenier", dataIndex: "nylonDenier", width: 90, align: "center" as const },
      { title: "落筒计长器", key: "downTubeCounter", dataIndex: "downTubeCounter", width: 110, align: "center" as const },
      { title: "成品卷重", key: "finishedRollWeight", dataIndex: "finishedRollWeight", width: 90, align: "center" as const },
      { title: "设定计时器", key: "setTimer", dataIndex: "setTimer", width: 110, align: "center" as const },
      { title: "综合纤度", key: "comprehensiveDenier", dataIndex: "comprehensiveDenier", width: 100, align: "center" as const },
      { title: "出线速度", key: "outputSpeed", dataIndex: "outputSpeed", width: 100, align: "center" as const },
      { title: "时间天数(分)", key: "timeDays", dataIndex: "timeDays", width: 110, align: "center" as const },
      { title: "时间月数", key: "timeMonths", dataIndex: "timeMonths", width: 90, align: "center" as const },
      {
        title: "分配员工",
        key: "employeeIds",
        width: 150,
        render: (_v: any, row: Api.FactoryOrders.FactoryOrders) => {
          const names = people(row);
          return names ? (
            <Text>{names}</Text>
          ) : (
            <Text type="tertiary">未分配</Text>
          );
        },
      },
      {
        title: "备注",
        key: "remark",
        dataIndex: "remark",
        width: 220,
        ellipsis: { tooltip: true },
      },
      {
        title: "图片",
        key: "images",
        width: 140,
        align: "center" as const,
        render: (text: string) => {
          const list = imageList(text);
          if (!list.length) return <Text type="tertiary">—</Text>;
          return (
            <ImagePreview className="flex flex-wrap gap2">
              {list.map((item: any, index: number) => (
                <Image
                  key={item.uid || index}
                  src={item.url}
                  width={38}
                  height={38}
                  alt={`图片-${index}`}
                  imgStyle={{ objectFit: "cover" }}
                />
              ))}
            </ImagePreview>
          );
        },
      },
      {
        title: "操作",
        key: "action",
        fixed: "right" as const,
        width: 240,
        align: "center" as const,
        render: (_v: any, row: Api.FactoryOrders.FactoryOrders) => (
          <Space spacing={4}>
            <Button size="small" onClick={() => openEdit(row)}>
              编辑
            </Button>
            <Button
              size="small"
              type="primary"
              onClick={() => navigate(`/factory-orders/${row.id}`)}
            >
              详情
            </Button>
            <Button size="small" onClick={() => openCopy(row)}>
              复制
            </Button>
            <Dropdown
              trigger="click"
              position="bottomRight"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item
                    icon={<IconDelete />}
                    onClick={() => handleDelete(row)}
                  >
                    删除订单
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button size="small" icon={<IconMore />} />
            </Dropdown>
          </Space>
        ),
      },
    ];
  }, [query.pageNum, query.pageSize, staffMap, navigate]);

  return (
    <div>
      <OrderSearch
        value={{
          orderNo: query.orderNo,
          model: query.model,
          startTime: query.startTime,
          endTime: query.endTime,
        }}
        isMobile={isMobile}
        onSearch={handleSearch}
        onReset={handleReset}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <Text type="tertiary">
          共 {total} 条
          {selected.length > 0 ? ` · 已选 ${selected.length} 条` : ""}
        </Text>
        <Space wrap>
          {selected.length > 0 && (
            <>
              <Button
                size="small"
                icon={<IconDownload />}
                onClick={() => setExportVisible(true)}
              >
                导出选中
              </Button>
              <Button size="small" onClick={() => setSelected([])}>
                取消选择
              </Button>
            </>
          )}
          <Button
            icon={<IconDownload />}
            onClick={() => setExportVisible(true)}
          >
            导出
          </Button>
          <Button icon={<IconRefresh />} onClick={() => load()} loading={loading}>
            刷新
          </Button>
          <Button type="primary" icon={<IconPlus />} onClick={openAdd}>
            新增订单
          </Button>
        </Space>
      </div>

      {isMobile ? (
        <>
          {loading && !data.length ? (
            <Card bodyStyle={{ padding: 32 }}>
              <div style={{ textAlign: "center" }}>
                <Spin size="large" />
                <div style={{ marginTop: 12 }}>
                  <Text type="tertiary">正在加载订单…</Text>
                </div>
              </div>
            </Card>
          ) : data.length === 0 ? (
            <Card bodyStyle={{ padding: 32 }}>
              <Empty
                title="暂无订单"
                description="没有找到符合条件的订单"
              >
                <Button type="primary" icon={<IconPlus />} onClick={openAdd}>
                  新增订单
                </Button>
              </Empty>
            </Card>
          ) : (
            <div>
              {data.map((order, index) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  index={(query.pageNum - 1) * query.pageSize + index + 1}
                  staffNames={staffMap}
                  selected={selected.some((key) => Number(key) === Number(order.id))}
                  onSelect={(checked) => toggleSelect(Number(order.id), checked)}
                  onOpen={() => navigate(`/factory-orders/${order.id}`)}
                  onEdit={() => openEdit(order)}
                  onCopy={() => openCopy(order)}
                  onDelete={() => handleDelete(order)}
                />
              ))}
            </div>
          )}

          {total > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                marginTop: 16,
              }}
            >
              <Pagination
                total={total}
                currentPage={query.pageNum}
                pageSize={query.pageSize}
                showSizeChanger
                pageSizeOpts={[10, 20, 50, 100]}
                onPageChange={(page: number) =>
                  setQuery((prev) => ({ ...prev, pageNum: page }))
                }
                onPageSizeChange={(size: number) =>
                  setQuery((prev) => ({ ...prev, pageNum: 1, pageSize: size }))
                }
              />
            </div>
          )}
        </>
      ) : (
        <Card bodyStyle={{ padding: 0 }}>
          <Table
            loading={loading}
            columns={columns as any}
            dataSource={data as any}
            rowKey={(row: any) => row.id}
            pagination={{
              currentPage: query.pageNum,
              pageSize: query.pageSize,
              total,
              showSizeChanger: true,
              pageSizeOpts: [10, 20, 50, 100],
              onPageChange: (page: number) =>
                setQuery((prev) => ({ ...prev, pageNum: page })),
              onPageSizeChange: (size: number) =>
                setQuery((prev) => ({ ...prev, pageNum: 1, pageSize: size })),
            }}
            rowSelection={{
              selectedRowKeys: selected,
              onChange: (keys) => setSelected(keys || []),
            }}
            scroll={{ x: 3900 }}
            empty={
              <Empty
                title="暂无订单"
                description="没有找到符合条件的订单"
                style={{ padding: 24 }}
              />
            }
          />
        </Card>
      )}

      <OrderForm
        visible={formVisible}
        operateType={operateType}
        rowData={rowData}
        staff={staff}
        isMobile={isMobile}
        onCancel={() => setFormVisible(false)}
        onConfirm={() => {
          setFormVisible(false);
          load();
        }}
      />

      <ExportDialog
        visible={exportVisible}
        selectedCount={selected.length}
        loading={exporting}
        onCancel={() => setExportVisible(false)}
        onExport={handleExport}
        onDownloadTemplate={handleDownloadTemplate}
      />
    </div>
  );
}
