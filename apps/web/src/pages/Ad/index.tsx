import React from "react";
import {
  Button,
  Card,
  Image,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import { IconDelete } from "@douyinfe/semi-icons";
import { useTable, useTableOperate } from "@/hooks/tables/useTable";
import TableHeaderExtraOperation from "@/components/Table/TableHeaderExtraOperation";
import AdOperate from "./modules/AdOperate";
import AdSearch from "./modules/AdSearch";
import {
  fetchDeleteAd,
  fetchGetAdList,
  fetchGetAdPositions,
  fetchUpdateAdStatus,
} from "@/api/Ad";

const { Text } = Typography;

/** 状态标签：1=启用（绿色）、0=停用（灰色），与后端 ad.StatusEnabled 对齐 */
const renderStatusTag = (status: number) => {
  const enabled = Number(status) === 1;
  return (
    <Tag color={enabled ? "green" : "grey"} size="small">
      {enabled ? "启用" : "停用"}
    </Tag>
  );
};

/**
 * 广告管理（设置 -> 广告管理）
 *
 * 维护客户端（文件找回）与官网的轮播广告：图片、跳转链接、广告位、排序、
 * 启停状态与投放时间窗。客户端通过公开接口 GET /ad/list?position=app_banner
 * 匿名读取，因此这里保存的内容会直接影响客户端顶栏的轮播图。
 */
const AdManagement: React.FC = () => {
  // 广告位选项由后端白名单提供（避免前后端各写一份枚举）
  const [positions, setPositions] = React.useState<Api.Ad.AdPositionOption[]>([]);

  const loadPositions = React.useCallback(async () => {
    const { data, error } = await fetchGetAdPositions();
    if (error || !data) return;
    setPositions(data.options || []);
  }, []);

  React.useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const positionLabel = (value: string) =>
    positions.find((item) => item.value === value)?.label || value || "-";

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
    apiFn: fetchGetAdList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      keyword: "",
      position: "",
      status: null,
    },
    columns: () => [
      {
        title: "预览",
        key: "imageUrl",
        width: 130,
        align: "center",
        render: (imageUrl: string) =>
          imageUrl ? (
            <Image
              src={imageUrl}
              width={110}
              height={62}
              style={{ objectFit: "cover", borderRadius: 6 }}
              preview
              fallback={<Text type="tertiary">加载失败</Text>}
            />
          ) : (
            <Text type="tertiary">-</Text>
          ),
      },
      {
        title: "标题",
        key: "title",
        dataIndex: "title",
        width: 160,
        render: (text: string) => <Text ellipsis={{ showTooltip: true }}>{text}</Text>,
      },
      {
        title: "广告位",
        key: "position",
        dataIndex: "position",
        width: 200,
        align: "center",
        render: (position: string) => (
          <Tag color="blue" size="small">
            {positionLabel(position)}
          </Tag>
        ),
      },
      {
        title: "跳转链接",
        key: "linkUrl",
        dataIndex: "linkUrl",
        width: 200,
        render: (linkUrl: string) =>
          linkUrl ? (
            <Text
              link={{ href: linkUrl, target: "_blank" }}
              ellipsis={{ showTooltip: true }}
            >
              {linkUrl}
            </Text>
          ) : (
            <Text type="tertiary">不可点击</Text>
          ),
      },
      {
        title: "排序",
        key: "sort",
        dataIndex: "sort",
        width: 80,
        align: "center",
      },
      {
        title: "状态",
        key: "status",
        dataIndex: "status",
        width: 140,
        align: "center",
        render: (status: number, record: Api.Ad.AdItem) => (
          <Space>
            {renderStatusTag(status)}
            <Switch
              size="small"
              checked={Number(status) === 1}
              onChange={() => toggleStatus(record)}
            />
          </Space>
        ),
      },
      {
        title: "投放时间",
        key: "startTime",
        dataIndex: "startTime",
        width: 210,
        align: "center",
        render: (_text: string, record: Api.Ad.AdItem) => {
          if (!record.startTime && !record.endTime) {
            return <Text type="tertiary">长期有效</Text>;
          }
          const start = record.startTime || "立即";
          const end = record.endTime || "不限";
          return (
            <Text size="small">
              {start} ~ {end}
            </Text>
          );
        },
      },
      {
        title: "操作",
        key: "operate",
        fixed: "right",
        width: 200,
        align: "center",
        render: (_text: string, record: Api.Ad.AdItem) => (
          <Space>
            <Button type="primary" size="small" onClick={() => edit(record.id!)}>
              编辑
            </Button>
            <Popconfirm
              title="删除这条广告？"
              content="删除后客户端轮播位会立刻少一条，此操作不可撤销"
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

  // 用函数声明而不是箭头常量：列的 render 里会先引用、后定义
  function edit(id: CommonType.IdType) {
    handleEdit("id", id);
  }

  async function handleDelete(id: CommonType.IdType) {
    const { error } = await fetchDeleteAd(id);
    if (error) return;
    Toast.success("删除成功");
    getData();
  }

  async function toggleStatus(record: Api.Ad.AdItem) {
    const next = Number(record.status) === 1 ? 0 : 1;
    const { error } = await fetchUpdateAdStatus(record.id, next);
    if (error) return;
    Toast.success(next === 1 ? "已启用" : "已停用");
    getData();
  }

  const handleBatchDelete = async () => {
    const ids = (checkedRowKeys || []) as CommonType.IdType[];
    if (ids.length === 0) return;
    for (const id of ids) {
      await fetchDeleteAd(id);
    }
    Toast.success(`已删除 ${ids.length} 条广告`);
    getData();
  };

  return (
    <div>
      <AdSearch
        model={searchParams}
        positions={positions}
        onSearch={(value: Api.Ad.AdSearchParams) =>
          // 搜索参数中的 pageSize 允许为 null，而归一化后的分页查询参数只接受 number | undefined
          getDataByPage({ ...value, pageSize: value.pageSize ?? undefined })
        }
        onReset={resetSearchParams}
      />

      <Card
        className="flex-[4] mt4"
        title="广告列表"
        bodyStyle={{ padding: 10, height: "100%" }}
        headerExtraContent={
          <TableHeaderExtraOperation
            onAdd={handleAdd}
            onDelete={handleBatchDelete}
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

      <AdOperate
        visible={sideSheelVisible}
        rowData={editingData}
        operateType={operateType}
        positions={positions}
        onCancel={closeSideSheel}
        onConfirm={getData}
        getData={getData}
      />
    </div>
  );
};

export default AdManagement;
