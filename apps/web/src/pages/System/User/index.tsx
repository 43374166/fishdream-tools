import React from "react";
import { useTable, useTableOperate } from "@/hooks/tables/useTable";
import { fetchGetSystemUserList, fetchDeleteSystemUser } from "@/api/System/system";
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
import UserOperate from "./modules/UserOperate";
import UserSearch from "./modules/UserSearch";
import UserChangePwd from "./modules/UserChangePwd";
import { IconDelete, IconEdit, IconKey } from "@douyinfe/semi-icons";
import { useDict } from "@/hooks/useDict";

const { Text } = Typography;

const SystemUserManagement: React.FC = () => {
  useDict("sys_user_sex")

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
    apiFn: fetchGetSystemUserList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      username: "",
      nickname: "",
    },
    columns: () => [
      {
        title: "用户ID",
        key: "id",
        dataIndex: "id",
        width: 80,
        align: "center",
      },
      {
        title: "用户名",
        key: "username",
        dataIndex: "username",
        width: 120,
        align: "center",
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text}</Text>
        ),
      },
      {
        title: "昵称",
        key: "nickname",
        dataIndex: "nickname",
        width: 120,
        align: "center",
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text}</Text>
        ),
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
        title: "手机号",
        key: "phone",
        dataIndex: "phone",
        width: 120,
        align: "center",
      },
      {
        title: "角色",
        key: "roles",
        dataIndex: "roles",
        width: 150,
        align: "center",
        render: (roles: Api.System.Role) => (
          <Text ellipsis={{ showTooltip: true }}>
            { roles.roleName }
          </Text>
        ),
      },
      {
        title: "性别",
        key: "sex",
        dataIndex: "sex",
        width: 80,
        align: "center",
        render: (gender: string) => (
          <span>{gender === '0' ? '男' : gender === '1' ? '女' : '未知'}</span>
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
        title: "最后登录IP",
        key: "loginIp",
        dataIndex: "loginIp",
        width: 120,
        align: "center",
      },
      {
        title: "最后登录时间",
        key: "loginDate",
        dataIndex: "loginDate",
        width: 150,
        align: "center",
      },
      {
        title: "操作",
        key: "action",
        fixed: "right",
        width: 200,
        align: "center",
        render: (_text: string, record: Api.System.SystemUser) => (
          record.roles.roleKey !== 'superadmin' ? <Space>
            <Button
              type="primary"
              size="small"
              icon={<IconEdit />}
              onClick={() => edit(record.id!)}
            />
            <Button
              type="primary"
              size="small"
              icon={<IconKey />}
              onClick={() => handleChangePassword(record)}
            >
            </Button>
            <Popconfirm
              title={"删除"}
              content="确定要删除这个用户吗？"
              position="bottom"
              onConfirm={() => handleDelete(record.id)}
            >
              <Button size="small" type="danger" icon={<IconDelete />}>
              </Button>
            </Popconfirm>
          </Space> : null
        ),
      },
    ],
    immediate: true,
  });

  // 修改密码相关状态
  const [changePwdVisible, setChangePwdVisible] = React.useState(false);
  const [changePwdUser, setChangePwdUser] = React.useState<Partial<Api.System.SystemUser> | null>(null);

  const {
    handleAdd,
    sideSheelVisible,
    handleEdit,
    operateType,
    editingData,
    closeSideSheel,
  } = useTableOperate(data, getData);

  async function edit(id: CommonType.IdType) {
    handleEdit("id", id);
  }

  async function handleDelete(id: CommonType.IdType) {
    const { error } = await fetchDeleteSystemUser(id);

    if (!error) {
      Toast.success("删除成功");
      getData();
    }
  }

  // 处理修改密码
  const handleChangePassword = (user: Partial<Api.System.SystemUser>) => {
    setChangePwdUser(user);
    setChangePwdVisible(true);
  };

  // 关闭修改密码弹窗
  const closeChangePwd = () => {
    setChangePwdVisible(false);
    setChangePwdUser(null);
  };

  return (
    <div>
      <UserSearch
        model={searchParams}
        onSearch={(value: Api.System.SystemUserSearchParams) =>
          // 搜索参数中的 pageSize 允许为 null，而归一化后的分页查询参数只接受 number | undefined
          getDataByPage({ ...value, pageSize: value.pageSize ?? undefined })
        }
        onReset={resetSearchParams}
      />

      <Card
        className="flex-[4] mt4"
        title={`用户列表`}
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

      <UserOperate
        visible={sideSheelVisible}
        rowData={editingData}
        operateType={operateType}
        onCancel={closeSideSheel}
        onConfirm={getData}
      />

      <UserChangePwd
        visible={changePwdVisible}
        rowData={changePwdUser}
        onCancel={closeChangePwd}
        onConfirm={closeChangePwd}
      />
    </div>
  );
};

export default SystemUserManagement;
