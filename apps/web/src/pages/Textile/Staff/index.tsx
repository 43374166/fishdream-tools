import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import {
  IconDelete,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconUserAdd,
} from "@douyinfe/semi-icons";
import useIsMobile from "@/hooks/useIsMobile";
import useStaffOptions from "@/hooks/useStaffOptions";
import {
  fetchDeleteStaff,
  fetchMachineList,
  fetchUpdateStaff,
} from "@/api/Textile";
import { fetchGetFactoryOrderList } from "@/api/Order";
import { parseEmployeeIds, unwrapList } from "@/utils/textile";
import StaffForm from "./modules/StaffForm";

const { Text } = Typography;
const AnySelect = Select as any;

const POSITIONS = [
  "挡车工",
  "机修工",
  "班组长",
  "质检员",
  "仓管",
  "车间管理",
];

export default function StaffPage() {
  const isMobile = useIsMobile();
  const { staff, loading, reload } = useStaffOptions(true, true);
  const [machines, setMachines] = useState<Api.Textile.Machine[]>([]);
  const [orders, setOrders] = useState<Api.FactoryOrders.FactoryOrders[]>([]);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<"all" | "on" | "off">("all");
  const [position, setPosition] = useState("all");
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<Api.Textile.Staff | null>(null);

  useEffect(() => {
    let alive = true;
    const loadRelated = async () => {
      const machineResult = await fetchMachineList();
      if (alive && !machineResult.error) {
        setMachines(unwrapList<Api.Textile.Machine>(machineResult.data).rows);
      }

      let page = 1;
      let all: Api.FactoryOrders.FactoryOrders[] = [];
      let total = 0;
      for (let i = 0; i < 50; i += 1) {
        const result = await fetchGetFactoryOrderList({
          pageNum: page,
          pageSize: 100,
          orderByColumn: "id",
          isAsc: "desc",
        } as any);
        if (result.error) break;
        const list = unwrapList<Api.FactoryOrders.FactoryOrders>(result.data);
        total = list.total;
        all = all.concat(list.rows);
        if (all.length >= total || !list.rows.length) break;
        page += 1;
      }
      if (alive) setOrders(all);
    };
    loadRelated();
    return () => {
      alive = false;
    };
  }, []);

  const positions = useMemo(() => {
    const set = new Set<string>(POSITIONS);
    staff.forEach((item) => item.position && set.add(item.position));
    return Array.from(set).sort();
  }, [staff]);

  const machineCounts = useMemo(() => {
    const map = new Map<number, number>();
    machines.forEach((machine) => {
      parseEmployeeIds(machine.employeeIds).forEach((id) => {
        map.set(id, (map.get(id) || 0) + 1);
      });
    });
    return map;
  }, [machines]);

  const orderCounts = useMemo(() => {
    const map = new Map<number, number>();
    orders.forEach((order) => {
      parseEmployeeIds(order.employeeIds).forEach((id) => {
        map.set(id, (map.get(id) || 0) + 1);
      });
    });
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return staff
      .filter((item) => {
        if (status === "on" && item.status === 0) return false;
        if (status === "off" && item.status !== 0) return false;
        if (position !== "all" && item.position !== position) return false;
        if (!kw) return true;
        return [item.name, item.employeeNo, item.phone, item.position]
          .filter(Boolean)
          .some((text) => String(text).toLowerCase().includes(kw));
      })
      .sort((a, b) => {
        const sa = a.status === 0 ? 1 : 0;
        const sb = b.status === 0 ? 1 : 0;
        if (sa !== sb) return sa - sb;
        return (a.name || "").localeCompare(b.name || "", "zh-CN");
      });
  }, [staff, keyword, status, position]);

  const openAdd = () => {
    setEditing(null);
    setFormVisible(true);
  };

  const openEdit = (employee: Api.Textile.Staff) => {
    setEditing(employee);
    setFormVisible(true);
  };

  const toggleStatus = async (employee: Api.Textile.Staff) => {
    if (!employee.id) return;
    const nextStatus = employee.status === 0 ? 1 : 0;
    const { error } = await fetchUpdateStaff({ ...employee, status: nextStatus });
    if (error) {
      Toast.error("状态更新失败");
      return;
    }
    Toast.success(nextStatus === 1 ? "员工已启用" : "员工已停用");
    reload();
  };

  const handleDelete = (employee: Api.Textile.Staff) => {
    if (!employee.id) return;
    const machinesCount = machineCounts.get(employee.id) || 0;
    const ordersCount = orderCounts.get(employee.id) || 0;
    const assignments =
      machinesCount || ordersCount
        ? `该员工当前负责 ${machinesCount} 台机台、参与 ${ordersCount} 个订单，删除后这些分配会显示为「已删除员工」。`
        : "删除后不可恢复。";

    Modal.confirm({
      title: `删除员工「${employee.name}」`,
      content: assignments,
      okType: "danger",
      motion: false,
      onOk: async () => {
        const { error } = await fetchDeleteStaff(employee.id as number);
        if (error) {
          Toast.error("删除失败");
          throw error;
        }
        Toast.success("员工已删除");
        reload();
      },
    });
  };

  const resetFilters = () => {
    setKeyword("");
    setStatus("all");
    setPosition("all");
  };

  const timeText = (employee: Api.Textile.Staff) => {
    if (!employee.workStartTime && !employee.workEndTime) return "—";
    return `${employee.workStartTime || "--:--"} - ${
      employee.workEndTime || "--:--"
    }`;
  };

  const shiftDaysText = (employee: Api.Textile.Staff) =>
    employee.shiftDays ? `每 ${employee.shiftDays} 天` : "—";

  const columns = useMemo(
    () => [
      {
        title: "姓名",
        dataIndex: "name",
        width: 150,
        render: (name: string, row: Api.Textile.Staff) => {
          const machineCount = row.id ? machineCounts.get(row.id) || 0 : 0;
          const orderCount = row.id ? orderCounts.get(row.id) || 0 : 0;
          return (
            <div>
              <Text strong>{name || "—"}</Text>
              <div>
                <Text type="tertiary" size="small">
                  {machineCount} 台 / {orderCount} 单
                </Text>
              </div>
            </div>
          );
        },
      },
      {
        title: "工号",
        dataIndex: "employeeNo",
        width: 110,
        render: (value: string) => value || "—",
      },
      {
        title: "岗位",
        dataIndex: "position",
        width: 110,
        render: (value: string) => (value ? <Tag color="blue">{value}</Tag> : "—"),
      },
      {
        title: "班次",
        dataIndex: "shift",
        width: 90,
        render: (value: string) => value || "—",
      },
      {
        title: "上下班时间",
        key: "workTime",
        width: 150,
        render: (_: any, row: Api.Textile.Staff) => timeText(row),
      },
      {
        title: "换班周期",
        dataIndex: "shiftDays",
        width: 110,
        render: (_: any, row: Api.Textile.Staff) => shiftDaysText(row),
      },
      {
        title: "手机号",
        dataIndex: "phone",
        width: 140,
        render: (value: string) => value || "—",
      },
      {
        title: "状态",
        dataIndex: "status",
        width: 90,
        render: (value: number) =>
          value === 0 ? <Tag>停用</Tag> : <Tag color="green">在职</Tag>,
      },
      {
        title: "操作",
        key: "action",
        width: 210,
        render: (_: any, row: Api.Textile.Staff) => (
          <Space spacing={4}>
            <Button size="small" onClick={() => openEdit(row)}>
              编辑
            </Button>
            <Button size="small" onClick={() => toggleStatus(row)}>
              {row.status === 0 ? "启用" : "停用"}
            </Button>
            <Button
              size="small"
              type="danger"
              theme="borderless"
              onClick={() => handleDelete(row)}
            >
              删除
            </Button>
          </Space>
        ),
      },
    ],
    [machineCounts, orderCounts]
  );

  return (
    <div>
      <Card
        title="人员添加"
        bodyStyle={{ padding: 16 }}
        style={{ marginBottom: 16 }}
      >
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "flex-end",
          }}
        >
          <div style={{ width: isMobile ? "100%" : 260 }}>
            <Text type="tertiary" size="small">
              关键字
            </Text>
            <Input
              value={keyword}
              onChange={setKeyword}
              prefix={<IconSearch />}
              placeholder="姓名 / 工号 / 手机号"
              showClear
            />
          </div>
          <div style={{ width: isMobile ? "calc(50% - 6px)" : 150 }}>
            <Text type="tertiary" size="small">
              岗位
            </Text>
            <AnySelect
              value={position}
              onChange={(value: any) => setPosition(String(value))}
              style={{ width: "100%" }}
              optionList={[
                { value: "all", label: "全部岗位" },
                ...positions.map((item) => ({ value: item, label: item })),
              ]}
            />
          </div>
          <div style={{ width: isMobile ? "calc(50% - 6px)" : 130 }}>
            <Text type="tertiary" size="small">
              状态
            </Text>
            <AnySelect
              value={status}
              onChange={(value: any) => setStatus(value)}
              style={{ width: "100%" }}
              optionList={[
                { value: "all", label: "全部" },
                { value: "on", label: "在职" },
                { value: "off", label: "停用" },
              ]}
            />
          </div>
          <Button onClick={resetFilters}>重置</Button>
        </div>
      </Card>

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
        <Text type="tertiary">共 {staff.length} 名员工</Text>
        <Space wrap>
          <Button icon={<IconRefresh />} onClick={reload} loading={loading}>
            刷新
          </Button>
          <Button type="primary" icon={<IconPlus />} onClick={openAdd}>
            新增员工
          </Button>
        </Space>
      </div>

      {isMobile ? (
        <>
          {loading && !staff.length ? (
            <Card bodyStyle={{ padding: 32 }}>
              <Text type="tertiary">正在加载员工档案…</Text>
            </Card>
          ) : filtered.length === 0 ? (
            <Card bodyStyle={{ padding: 32 }}>
              <Empty
                title={staff.length ? "没有符合筛选条件的员工" : "还没有员工"}
                description={
                  staff.length
                    ? "换个关键字或重置筛选试试"
                    : "添加第一位员工后，就可以在订单和机台里分配"
                }
              >
                <Button
                  type="primary"
                  icon={<IconPlus />}
                  onClick={openAdd}
                >
                  新增员工
                </Button>
              </Empty>
            </Card>
          ) : (
            filtered.map((employee) => {
              const isOff = employee.status === 0;
              const machineCount = employee.id
                ? machineCounts.get(employee.id) || 0
                : 0;
              const orderCount = employee.id
                ? orderCounts.get(employee.id) || 0
                : 0;
              return (
                <Card
                  key={employee.id}
                  style={{ marginBottom: 12 }}
                  bodyStyle={{ padding: 16 }}
                  title={
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <div>
                        <Text strong>{employee.name}</Text>
                        <div>
                          <Text type="tertiary" size="small">
                            {employee.employeeNo
                              ? `工号 ${employee.employeeNo}`
                              : "未填写工号"}
                          </Text>
                        </div>
                      </div>
                      <Tag color={isOff ? undefined : "green"}>
                        {isOff ? "停用" : "在职"}
                      </Tag>
                    </div>
                  }
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px 16px",
                    }}
                  >
                    {[
                      ["岗位", employee.position || "—"],
                      ["班次", employee.shift || "—"],
                      ["上下班时间", timeText(employee)],
                      ["换班周期", shiftDaysText(employee)],
                      ["手机号", employee.phone || "—"],
                      ["负责", `${machineCount} 台 / ${orderCount} 单`],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <Text type="tertiary" size="small">
                          {label}
                        </Text>
                        <div>
                          <Text>{value}</Text>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 8,
                      marginTop: 12,
                    }}
                  >
                    <Button
                      size="small"
                      icon={<IconEdit />}
                      onClick={() => openEdit(employee)}
                    >
                      编辑
                    </Button>
                    <Button
                      size="small"
                      onClick={() => toggleStatus(employee)}
                    >
                      {isOff ? "启用" : "停用"}
                    </Button>
                    <Button
                      size="small"
                      type="danger"
                      theme="borderless"
                      icon={<IconDelete />}
                      onClick={() => handleDelete(employee)}
                    >
                      删除
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </>
      ) : (
        <Card bodyStyle={{ padding: 0 }}>
          <Table
            loading={loading}
            columns={columns as any}
            dataSource={filtered as any}
            rowKey="id"
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              pageSizeOpts: [10, 20, 50],
              showTotal: true,
            }}
            scroll={{ x: 1160 }}
            empty={
              <Empty
                title="暂无员工"
                description="点击右上角「新增员工」开始录入"
                style={{ padding: 24 }}
              >
                <Button
                  type="primary"
                  icon={<IconUserAdd />}
                  onClick={openAdd}
                >
                  新增员工
                </Button>
              </Empty>
            }
          />
        </Card>
      )}

      <StaffForm
        visible={formVisible}
        employee={editing}
        isMobile={isMobile}
        onCancel={() => setFormVisible(false)}
        onSaved={reload}
      />
    </div>
  );
}
