import React from "react";
import { useTable, useTableOperate } from "@/hooks/tables/useTable";
import { fetchGetRoleList, fetchDeleteRole } from "@/api/System/system";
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
import RoleOperate from "./modules/RoleOperate";
import RoleSearch from "./modules/RoleSearch";
import { IconDelete } from "@douyinfe/semi-icons";

const { Text } = Typography;

const RoleManagement: React.FC = () => {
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
    apiFn: fetchGetRoleList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      roleName: "",
      roleKey: "",
    },
    columns: () => [
      {
        title: "角色名称",
        key: "roleName",
        dataIndex: "roleName",
        width: 150,
        align: "center",
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text}</Text>
        ),
      },
      {
        title: "角色标识",
        key: "roleKey",
        dataIndex: "roleKey",
        width: 120,
        align: "center",
      },
      {
        title: "排序",
        key: "roleSort",
        dataIndex: "roleSort",
        width: 80,
        align: "center",
      },
      {
        title: "数据范围",
        key: "dataScope",
        dataIndex: "dataScope",
        width: 120,
        align: "center",
        render: (dataScope: string) => {
          const scopeMap = {
            '1': '全部数据',
            '2': '自定义数据',
            '3': '本部门数据',
            '4': '本部门及以下数据',
            '5': '仅本人数据'
          }
          return <span>{scopeMap[dataScope as keyof typeof scopeMap] || dataScope}</span>
        }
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
        title: "创建时间",
        key: "createTime",
        dataIndex: "createTime",
        width: 150,
        align: "center",
      },
      {
        title: "操作",
        key: "action",
        fixed: "right",
        width: 200,
        align: "center",
        render: (_text: string, record: Api.System.Role) => (
          record.roleKey !== 'superadmin' ? <Space>
            <Button
              type="primary"
              size="small"
              onClick={() => edit(record.roleId!)}
            >
              编辑
            </Button>
            <Popconfirm
              title={"删除"}
              content="确定要删除这个角色吗？"
              position="bottom"
              onConfirm={() => handleDelete(record.roleId)}
            >
              <Button size="small" type="danger" icon={<IconDelete />}>
                删除
              </Button>
            </Popconfirm>
          </Space> : null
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

  async function edit(id: CommonType.IdType) {
    handleEdit("roleId", id);
  }

  async function handleDelete(id: CommonType.IdType) {
    const { error } = await fetchDeleteRole(id);

    if (!error) {
      Toast.success("删除成功");
      getData();
    }
  }

  return (
    <div>
      <RoleSearch
        model={searchParams}
        onSearch={(value: Api.System.RoleSearchParams) =>
          // 搜索参数中的 pageSize 允许为 null，而归一化后的分页查询参数只接受 number | undefined
          getDataByPage({ ...value, pageSize: value.pageSize ?? undefined })
        }
        onReset={resetSearchParams}
      />

      <Card
        className="flex-[4] mt4"
        title={`角色列表`}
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
          rowKey="roleId"
        />
      </Card>

      <RoleOperate
        visible={sideSheelVisible}
        rowData={editingData}
        operateType={operateType}
        onCancel={closeSideSheel}
        onConfirm={getData}
      />
    </div>
  );
};

export default RoleManagement;
