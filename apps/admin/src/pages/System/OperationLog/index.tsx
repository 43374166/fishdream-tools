import React, { useEffect, useRef, useState } from "react";
import { Button, Card, Popconfirm, Space, Table, Tag, Toast, Typography } from "@douyinfe/semi-ui";
import { IconDelete, IconFile, IconRefresh } from "@douyinfe/semi-icons";
import { useTable } from "@/hooks/tables/useTable";
import {
  fetchClearOperationLogs,
  fetchDeleteOperationLogs,
  fetchGetOperationLogDetail,
  fetchGetOperationLogList
} from "@/api/System";
import { useDict } from "@/hooks/useDict";
import { useI18n } from "@/utils/i18n";
import DictTag from "@/components/DictTag";
import OperationLogSearch from "./modules/OperationLogSearch";
import OperationLogDetail from "./modules/OperationLogDetail";

const { Text } = Typography;

/** HTTP 方法配色：让「删了什么」一眼可见（方法名本身不翻译） */
const METHOD_COLOR: Record<string, string> = {
  POST: "green",
  PUT: "blue",
  PATCH: "blue",
  DELETE: "red"
};

const OperationLogPage: React.FC = () => {
  const { t, locale } = useI18n();

  // 预加载字典：表格里的模块 / 动作 / 结果都由字典翻译
  useDict("sys_oper_module");
  useDict("sys_oper_action");
  useDict("sys_oper_result");

  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Api.System.OperationLog | null>(null);

  const {
    loading,
    data,
    columns,
    searchParams,
    getData,
    getDataByPage,
    resetSearchParams,
    rowSelection,
    checkedRowKeys,
    pagination,
    reloadColumns
  } = useTable({
    apiFn: fetchGetOperationLogList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      keyword: "",
      module: "",
      action: "",
      status: "all"
    },
    columns: () => [
      {
        title: t("operationLog.columns.time"),
        key: "createTime",
        dataIndex: "createTime",
        width: 170
      },
      {
        title: t("operationLog.columns.username"),
        key: "username",
        dataIndex: "username",
        width: 120,
        render: (text: string) => (
          <Text ellipsis={{ showTooltip: true }}>{text || "-"}</Text>
        )
      },
      {
        title: t("operationLog.columns.module"),
        key: "module",
        dataIndex: "module",
        width: 110,
        render: (module: string) => <DictTag dictType="sys_oper_module" value={module} />
      },
      {
        title: t("operationLog.columns.action"),
        key: "action",
        dataIndex: "action",
        width: 90,
        render: (action: string) => <DictTag dictType="sys_oper_action" value={action} />
      },
      {
        title: t("operationLog.columns.request"),
        key: "path",
        dataIndex: "path",
        width: 320,
        render: (_text: string, record: Api.System.OperationLog) => (
          <div className="flex items-center gap-2 min-w-0">
            <Tag size="small" color={(METHOD_COLOR[record.method] || "grey") as never}>
              {record.method}
            </Tag>
            <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 230 }}>
              {record.path}
            </Text>
          </div>
        )
      },
      {
        title: t("operationLog.columns.ip"),
        key: "ip",
        dataIndex: "ip",
        width: 130
      },
      {
        title: t("operationLog.columns.result"),
        key: "status",
        dataIndex: "status",
        width: 90,
        render: (status: number) => <DictTag dictType="sys_oper_result" value={status} />
      },
      {
        title: t("operationLog.columns.duration"),
        key: "durationMs",
        dataIndex: "durationMs",
        width: 90,
        render: (duration: number) => `${duration ?? 0} ms`
      },
      {
        title: t("operationLog.columns.operate"),
        key: "operate",
        width: 90,
        fixed: "right",
        render: (_text: string, record: Api.System.OperationLog) => (
          <Button size="small" icon={<IconFile />} onClick={() => openDetail(record)}>
            {t("operationLog.detail")}
          </Button>
        )
      }
    ],
    immediate: true
  });

  /**
   * useTable 的列只在首次渲染时创建一次，切换语言后表头不会自己变。
   * 这里在语言变化时重建一次列定义（保留用户的列显隐选择）。
   */
  const reloadRef = useRef(reloadColumns);
  reloadRef.current = reloadColumns;
  useEffect(() => {
    reloadRef.current();
  }, [locale]);

  async function openDetail(row: Api.System.OperationLog) {
    setDetailVisible(true);
    setDetail(row);
    setDetailLoading(true);
    const { data: full, error } = await fetchGetOperationLogDetail(row.id);
    setDetailLoading(false);
    if (!error && full) setDetail(full);
  }

  const handleBatchDelete = async () => {
    const { error } = await fetchDeleteOperationLogs(checkedRowKeys);
    if (error) return;
    Toast.success(t("operationLog.deleteSuccess"));
    getData();
  };

  const handleClear = async () => {
    const { error } = await fetchClearOperationLogs();
    if (error) return;
    Toast.success(t("operationLog.clearSuccess"));
    getDataByPage({}, 1);
  };

  return (
    <div>
      <OperationLogSearch
        model={searchParams as Api.System.OperationLogSearchParams}
        onSearch={(value) => getDataByPage({ ...value, pageSize: value.pageSize ?? undefined })}
        onReset={resetSearchParams}
      />

      <Card
        title={t("operationLog.title")}
        bodyStyle={{ padding: 10 }}
        headerExtraContent={
          <Space>
            <Button icon={<IconRefresh />} onClick={getData}>
              {t("operationLog.refresh")}
            </Button>
            <Popconfirm
              title={t("operationLog.deleteConfirmTitle")}
              content={t("operationLog.deleteConfirmContent")}
              position="bottomRight"
              onConfirm={handleBatchDelete}
            >
              <Button type="danger" icon={<IconDelete />} disabled={checkedRowKeys.length === 0}>
                {t("operationLog.delete")}
              </Button>
            </Popconfirm>
            <Popconfirm
              title={t("operationLog.clearConfirmTitle")}
              content={t("operationLog.clearConfirmContent")}
              position="bottomRight"
              onConfirm={handleClear}
            >
              <Button type="danger" theme="borderless">
                {t("operationLog.clear")}
              </Button>
            </Popconfirm>
          </Space>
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

      <OperationLogDetail
        visible={detailVisible}
        loading={detailLoading}
        log={detail}
        onCancel={() => setDetailVisible(false)}
      />
    </div>
  );
};

export default OperationLogPage;
