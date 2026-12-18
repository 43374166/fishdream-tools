import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banner,
  Button,
  Card,
  Descriptions,
  Divider,
  Input,
  Popconfirm,
  Select,
  SideSheet,
  Space,
  Spin,
  Table,
  Tag,
  TextArea,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import {
  IconAlertTriangle,
  IconDelete,
  IconEyeOpened,
  IconMail,
  IconRefresh,
  IconSearch,
} from "@douyinfe/semi-icons";
import { useTable } from "@/hooks/tables/useTable";
import {
  fetchDeleteWebsiteMessage,
  fetchGetWebsiteMessageDetail,
  fetchGetWebsiteMessageList,
  fetchGetWebsiteMessageUnreadCount,
  fetchUpdateWebsiteMessageStatus,
} from "@/api/Website";

const { Title, Text, Paragraph } = Typography;

/** 状态元数据：0 待跟进 / 1 已联系 / 2 已关闭（与后端约定一致） */
const STATUS_META: Record<number, { text: string; color: "orange" | "green" | "grey" }> = {
  0: { text: "待跟进", color: "orange" },
  1: { text: "已联系", color: "green" },
  2: { text: "已关闭", color: "grey" },
};

/** 状态下拉：全部（不带 status 条件）/ 待跟进 / 已联系 / 已关闭 */
const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "全部" },
  { value: "0", label: "待跟进" },
  { value: "1", label: "已联系" },
  { value: "2", label: "已关闭" },
];

/** 详情里可选的跟进状态（不含「全部」） */
const STATUS_EDIT_OPTIONS = [
  { value: "0", label: "待跟进" },
  { value: "1", label: "已联系" },
  { value: "2", label: "已关闭" },
];

/** 状态标签：0 待跟进=orange、1 已联系=green、2 已关闭=grey */
const renderStatusTag = (status: number) => {
  const meta = STATUS_META[Number(status)] ?? STATUS_META[0];
  return (
    <Tag color={meta.color} size="small">
      {meta.text}
    </Tag>
  );
};

/** 需求类型：后端用逗号分隔（如 "Web,小程序"），这里拆成标签展示 */
const renderDemandTypes = (value: string) => {
  const types = (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (types.length === 0) return <Text type="tertiary">-</Text>;

  return (
    <Space spacing={4} wrap>
      {types.map((type) => (
        <Tag key={type} color="blue" size="small">
          {type}
        </Tag>
      ))}
    </Space>
  );
};

/**
 * 官网留言管理
 * 留言由官网联系表单提交，后台只做跟进：查看详情、改状态 / 写备注、删除。
 */
const WebsiteMessagePage: React.FC = () => {
  // ===== 列表搜索条件 =====
  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchStatus, setSearchStatus] = useState<number | null>(null);

  // ===== 未跟进数量 =====
  const [unreadCount, setUnreadCount] = useState(0);

  // ===== 详情抽屉 =====
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Api.Website.WebsiteMessage | null>(null);
  const [editStatus, setEditStatus] = useState(0);
  const [editRemark, setEditRemark] = useState("");
  const [saving, setSaving] = useState(false);

  // 用于在表格列里触发刷新（表格列函数在 hook 初始化时只取一次）
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  /** 待跟进数量：进页面时展示一次，改状态 / 删除后再更新 */
  const loadUnreadCount = useCallback(async () => {
    const { data: unread, error } = await fetchGetWebsiteMessageUnreadCount();
    if (error || !unread) return;
    setUnreadCount(Number(unread.count) || 0);
  }, []);

  const {
    loading,
    columns,
    data,
    getData,
    pagination,
    searchParams,
    updateSearchParams,
    resetSearchParams,
  } = useTable<typeof fetchGetWebsiteMessageList>({
    apiFn: fetchGetWebsiteMessageList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      orderByColumn: "id",
      isAsc: "desc",
      keyword: null,
      status: null,
    },
    columns: () => [
      { title: "ID", dataIndex: "id", key: "id", width: 70, align: "center" },
      {
        title: "姓名",
        dataIndex: "name",
        key: "name",
        width: 110,
        render: (value: string) => value || "-",
      },
      {
        title: "电话",
        dataIndex: "phone",
        key: "phone",
        width: 140,
        render: (value: string) =>
          value ? (
            <Text link={{ href: `tel:${value}` }}>{value}</Text>
          ) : (
            <Text type="tertiary">-</Text>
          ),
      },
      {
        title: "需求类型",
        dataIndex: "demandTypes",
        key: "demandTypes",
        width: 180,
        render: (value: string) => renderDemandTypes(value),
      },
      {
        title: "需求描述",
        dataIndex: "message",
        key: "message",
        render: (value: string) => (
          <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 300 }}>
            {value || "-"}
          </Text>
        ),
      },
      {
        title: "状态",
        dataIndex: "status",
        key: "status",
        width: 90,
        align: "center",
        render: (value: number) => renderStatusTag(value),
      },
      { title: "提交时间", dataIndex: "createTime", key: "createTime", width: 170 },
      {
        title: "操作",
        key: "operate",
        width: 160,
        render: (_: unknown, record: Api.Website.WebsiteMessage) => (
          <Space spacing={4}>
            <Button
              size="small"
              theme="borderless"
              icon={<IconEyeOpened />}
              onClick={() => handleView(record.id)}
            >
              查看
            </Button>
            <Popconfirm
              title="确认删除这条留言？"
              content="删除后不可恢复"
              onConfirm={() => handleDelete(record.id)}
            >
              <Button size="small" type="danger" theme="borderless" icon={<IconDelete />}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    immediate: false,
  });

  useEffect(() => {
    refreshRef.current = async () => {
      await getData();
      await loadUnreadCount();
    };
  }, [getData, loadUnreadCount]);

  useEffect(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  const loadDetail = useCallback(async (id: CommonType.IdType) => {
    setDetailLoading(true);
    try {
      const { data: message, error } = await fetchGetWebsiteMessageDetail(id);
      if (error || !message) {
        setDetailVisible(false);
        return;
      }
      setDetail(message);
      setEditStatus(Number(message.status) || 0);
      setEditRemark(message.remark || "");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  /** 查看：先开抽屉再拉最新详情（列表数据可能已被别人改过） */
  const handleView = useCallback(
    async (id: CommonType.IdType) => {
      setDetail(null);
      setEditStatus(0);
      setEditRemark("");
      setDetailVisible(true);
      await loadDetail(id);
    },
    [loadDetail]
  );

  const handleDelete = useCallback(async (id: CommonType.IdType) => {
    const { error } = await fetchDeleteWebsiteMessage(id);
    if (error) return;
    Toast.success("留言已删除");
    await refreshRef.current();
  }, []);

  const handleSaveStatus = async () => {
    if (!detail) return;

    setSaving(true);
    try {
      const { error } = await fetchUpdateWebsiteMessageStatus(detail.id, {
        status: editStatus,
        // 始终带上 remark（哪怕是空串）：后端把「字段缺失」当作不修改备注，
        // 只有传空串才能真正把备注清空。
        remark: editRemark.trim(),
      });
      if (error) return;

      Toast.success("跟进状态已保存");
      setDetailVisible(false);
      await refreshRef.current();
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = () => {
    updateSearchParams({
      ...searchParams,
      pageNum: 1,
      keyword: searchKeyword.trim() || null,
      status: searchStatus,
    });
  };

  const handleResetSearch = () => {
    setSearchKeyword("");
    setSearchStatus(null);
    resetSearchParams();
  };

  const detailRows = useMemo(() => {
    if (!detail) return [];

    return [
      { key: "ID", value: detail.id },
      { key: "姓名", value: detail.name || "-" },
      {
        key: "联系电话",
        value: detail.phone ? (
          <Text link={{ href: `tel:${detail.phone}` }}>{detail.phone}</Text>
        ) : (
          "-"
        ),
      },
      { key: "需求类型", value: renderDemandTypes(detail.demandTypes) },
      { key: "来源", value: detail.source || "-" },
      {
        key: "提交页",
        value: detail.pageUrl ? (
          <Text
            link={{ href: detail.pageUrl, target: "_blank", rel: "noreferrer" }}
            ellipsis={{ showTooltip: true }}
            style={{ maxWidth: 260 }}
          >
            {detail.pageUrl}
          </Text>
        ) : (
          "-"
        ),
      },
      { key: "IP", value: detail.ip || "-" },
      { key: "提交时间", value: detail.createTime || "-" },
      { key: "更新时间", value: detail.updateTime || "-" },
    ];
  }, [detail]);

  return (
    <div className="w-full max-w-6xl mx-auto p-4">
      <Title heading={2} className="flex items-center mb-2">
        <IconMail className="mr-2" />
        官网留言
        <Tag className="ml-3" color={unreadCount > 0 ? "orange" : "grey"} size="large">
          待跟进 {unreadCount} 条
        </Tag>
      </Title>
      <Paragraph type="tertiary" className="mb-4">
        官网联系表单提交的留言，按「待跟进 → 已联系 → 已关闭」流转；留言由前台提交，后台只做跟进与清理。
      </Paragraph>

      {unreadCount > 0 && (
        <Banner
          type="warning"
          className="mb-4"
          icon={<IconAlertTriangle />}
          description={`有 ${unreadCount} 条留言还没有跟进，建议尽快联系客户。`}
        />
      )}

      {/* 留言列表 */}
      <Card title="留言列表">
        <Space className="mb-3" wrap>
          <Input
            value={searchKeyword}
            onChange={setSearchKeyword}
            placeholder="姓名 / 电话 / 需求描述"
            prefix={<IconSearch />}
            showClear
            style={{ width: 240 }}
          />
          <Select<string>
            value={searchStatus === null ? "all" : String(searchStatus)}
            onChange={(value) => setSearchStatus(value === "all" ? null : Number(value))}
            optionList={STATUS_FILTER_OPTIONS}
            style={{ width: 140 }}
          />
          <Button icon={<IconSearch />} onClick={handleSearch}>
            查询
          </Button>
          <Button onClick={handleResetSearch}>重置</Button>
          <Button icon={<IconRefresh />} onClick={() => getData()}>
            刷新
          </Button>
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={pagination}
          size="small"
        />
      </Card>

      {/* 详情 / 跟进 */}
      <SideSheet
        title="留言详情"
        size="medium"
        visible={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={
          <Space>
            <Button onClick={() => setDetailVisible(false)}>取消</Button>
            <Button
              theme="solid"
              type="primary"
              loading={saving}
              disabled={!detail}
              onClick={handleSaveStatus}
            >
              保存跟进
            </Button>
          </Space>
        }
      >
        {detailLoading || !detail ? (
          <div className="flex justify-center py-8">
            <Spin size="large" />
          </div>
        ) : (
          <>
            <Descriptions layout="horizontal" size="small" column={1} data={detailRows} />

            <Divider margin="12px 0" />

            <Text strong>需求描述</Text>
            <Paragraph className="mt-1 whitespace-pre-wrap">{detail.message || "-"}</Paragraph>

            <div className="mt-4">
              <Text strong>跟进状态</Text>
              <Select<string>
                className="mt-1"
                value={String(editStatus)}
                onChange={(value) => setEditStatus(Number(value))}
                optionList={STATUS_EDIT_OPTIONS}
                style={{ width: "100%" }}
              />
            </div>

            <div className="mt-4">
              <Text strong>跟进备注</Text>
              <TextArea
                className="mt-1"
                value={editRemark}
                onChange={setEditRemark}
                placeholder="例如：已电话沟通，等待报价确认"
                autosize={{ minRows: 3, maxRows: 6 }}
              />
            </div>
          </>
        )}
      </SideSheet>
    </div>
  );
};

export default WebsiteMessagePage;
