import React from "react";
import { useTable, useTableOperate } from "@/hooks/tables/useTable";
import { fetchGetDeptList, fetchGetDeptTree, fetchDeleteDept } from "@/api/System/system";
import TableHeaderExtraOperation from "@/components/Table/TableHeaderExtraOperation";
import {
  Button,
  Card,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  Toast,
} from "@douyinfe/semi-ui";
import DeptOperate from "./modules/DeptOperate";
import DeptSearch from "./modules/DeptSearch";
import { IconDelete } from "@douyinfe/semi-icons";

const { Text } = Typography;

interface DeptTreeNode extends Api.System.Dept {
  children?: DeptTreeNode[];
}

const DeptManagement: React.FC = () => {
  const [deptTree, setDeptTree] = React.useState<DeptTreeNode[]>([]);

  const {
    loading,
    searchParams,
    columns,
    data,
    getData,
    getDataByPage,
    rowSelection,
    resetSearchParams,
    pagination,
    checkedRowKeys,
  } = useTable({
    apiFn: fetchGetDeptList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      deptName: "",
      deptCode: "",
    },
    columns: () => [
      {
        title: "部门名称",
        key: "deptName",
        dataIndex: "deptName",
        width: 150,
        align: "center",
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text}</Text>
        ),
      },
      {
        title: "部门编码",
        key: "deptCode",
        dataIndex: "deptCode",
        width: 120,
        align: "center",
      },
      {
        title: "负责人",
        key: "leader",
        dataIndex: "leader",
        width: 100,
        align: "center",
      },
      {
        title: "联系电话",
        key: "phone",
        dataIndex: "phone",
        width: 120,
        align: "center",
      },
      {
        title: "邮箱",
        key: "email",
        dataIndex: "email",
        width: 150,
        align: "center",
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text}</Text>
        ),
      },
      {
        title: "状态",
        key: "status",
        dataIndex: "status",
        width: 80,
        align: "center",
        render: (status: string) => (
          <Tag type="solid" color={status === "0" ? "green" : "red"}>
            {status === "0" ? "正常" : "停用"}
          </Tag>
        ),
      },
      {
        title: "排序",
        key: "orderNum",
        dataIndex: "orderNum",
        width: 80,
        align: "center",
      },
      {
        title: "操作",
        key: "action",
        fixed: "right",
        width: 200,
        align: "center",
        render: (_text: string, record: Api.System.Dept) => (
          <Space>
            <Button
              type="primary"
              size="small"
              onClick={() => edit(record.id!)}
            >
              编辑
            </Button>
            <Popconfirm
              title={"删除"}
              content="确定要删除这个部门吗？"
              position="bottom"
              onConfirm={() => handleDelete(record.id)}
            >
              <Button size="small" type="danger" icon={<IconDelete />}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    immediate: true,
  });

  const {
    handleAdd,
    sideSheelVisible,
    handleEdit,
    operateType,
    editingData,
    closeSideSheel,
  } = useTableOperate(data, getData);

  // 获取部门树
  const fetchDeptTree = async () => {
    try {
      const { data, error} = await fetchGetDeptTree();
      if (!error) {
        setDeptTree(data || []);
      }
    } catch (error) {
      Toast.error("获取部门树失败" + error);
    }
  };

  async function edit(id: CommonType.IdType) {
    handleEdit("id", id);
  }

  async function handleDelete(id: CommonType.IdType) {
    const { error } = await fetchDeleteDept(id);

    if (!error) {
      Toast.success("删除成功");
      getData();
      fetchDeptTree();
    }
  }

  React.useEffect(() => {
    fetchDeptTree();
  }, []);

  return (
    <div>
      <DeptSearch
        model={searchParams}
        onSearch={(value: Api.System.DeptSearchParams) =>
          // 搜索参数中的 pageSize 允许为 null，而归一化后的分页查询参数只接受 number | undefined
          getDataByPage({ ...value, pageSize: value.pageSize ?? undefined })
        }
        onReset={resetSearchParams}
      />

      <Card
        className="flex-[4] mt4"
        title={`部门列表`}
        bodyStyle={{ padding: 10, height: "100%" }}
        headerExtraContent={
          <TableHeaderExtraOperation
            onAdd={handleAdd}
            disabledDelete={checkedRowKeys.length === 0}
            onRefresh={getData}
          />
        }
      >
        <Table
          loading={loading}
          columns={columns}
          dataSource={data}
          rowSelection={rowSelection}
          pagination={pagination}
          rowKey="id"
        />
      </Card>

      <DeptOperate
        visible={sideSheelVisible}
        rowData={editingData}
        operateType={operateType}
        onCancel={closeSideSheel}
        onConfirm={getData}
        deptTree={deptTree}
      />
    </div>
  );
};

export default DeptManagement;
