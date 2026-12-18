import {
  IconDelete,
  IconEdit,
  IconPlus,
  IconRefresh,
} from "@douyinfe/semi-icons";
import {
  Button,
  Card,
  Input,
  InputGroup,
  Popconfirm,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "@douyinfe/semi-ui";
import React, { useEffect } from "react";
import { useTable, useTableOperate } from "@/hooks/tables/useTable";
import TableHeaderExtraOperation from "@/components/Table/TableHeaderExtraOperation";
import DictTypeOperate from "./modules/DictTypeOperate";
import {
  fetchDeleteDictType,
  fetchGetDictTypeList,
  fetchDictDataList,
  fetchDeleteDictData,
} from "@/api/System";
import DictDataOperate from "./modules/DictDataOperate";
import { useDict } from "@/hooks/useDict";

const { Text } = Typography;

const Dict: React.FC = () => {
  useDict("sys_user_sex")
  const {
    loading: dictTypeLoading,
    data: dictTypeData,
    getData: getDictTypeData,
  } = useTable({
    apiFn: fetchGetDictTypeList,
    apiParams: { pageNum: 1, pageSize: 10, keyword: "" },
    columns: () => [],
    immediate: true,
  });
  const {
    sideSheelVisible: dictTypeVisible,
    handleAdd: dictTypeHandleAdd,
    handleEdit: dictTypeHandleEdit,
    editingData: dictTypeEditingData,
    operateType: dictTypeOperateType,
    closeSideSheel: dictTypeCloseSideSheel,
    onDeleted: dictTypeHandleDelete,
  } = useTableOperate(dictTypeData, getDictTypeData);

  const [currentDictType, setCurrentDictType] =
    React.useState<Api.System.DictType | null>(dictTypeData[0]);

  const {
    loading: dictDataLoading,
    data: dictData,
    getData: getDictData,
    columns: dictDataColumns,
    rowSelection: dictDataRowSelection,
    pagination: dictDataPagination,
    checkedRowKeys: dictDataCheckedRowKeys,
    updateSearchParams: updateDictDataSearchParams,
  } = useTable({
    apiFn: fetchDictDataList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      dictTypeId: currentDictType ? currentDictType.id : "0",
      dictLabel: "",
    },
    columns: () => [
      {
        title: "字典标签",
        key: "dictLabel",
        width: 100,
        render: (row: Api.System.DictData) => <Tag type="solid" color={row.listClass}>{row.dictLabel}</Tag>,
      },
      {
        title: "字典键值",
        key: "dictValue",
        dataIndex: "dictValue",
      },
      {
        title: "排序",
        dataIndex: "dictSort",
        key: "dictSort",
      },
      {
        title: "备注",
        dataIndex: "remark",
        key: "remark",
      },
      {
        title: "操作",
        key: "operate",
        fixed: true,
        width: 250,
        render: (row: Api.System.DictData) => {
          return (
            <div className="flex gap-2 items-center">
              <Button
                theme="solid"
                onClick={() => dictDataHandleEdit("id", row.id, [row])}
                icon={<IconEdit />}
              >
                编辑
              </Button>
              <Popconfirm
                title="确定是否要删除这个字典类型吗？"
                content="此修改将不可逆"
                onConfirm={() => deleteDictData(row)}
                onCancel={() => {}}
                position="bottom"
              >
                <Button type="danger" theme="solid" icon={<IconDelete />}>
                  删除
                </Button>
              </Popconfirm>
            </div>
          );
        },
      },
    ],
    immediate: false,
  });

  const {
    sideSheelVisible: dictDataSideSheelVisible,
    handleAdd: dictDataHandleAdd,
    handleEdit: dictDataHandleEdit,
    editingData: dictDataEditingData,
    operateType: dictDataOperateType,
    onDeleted: dictDataOnDeleted,
    closeSideSheel: dictDataCloseSideSheel,
  } = useTableOperate(dictData, getDictData);

  const handleChange = (item: Api.System.DictType) => {
    setCurrentDictType(item);
    updateDictDataSearchParams({
      dictTypeId: item.id,
      pageNum: 1,
      pageSize: 10
    } as never);
    getDictData();
  };

  const handleDelete = async (id: string | number) => {
    const { error } = await fetchDeleteDictType(id);
    if (error) return;
    dictTypeHandleDelete();
  };

  const deleteDictData = async (row: Api.System.DictData) => {
    const { error } = await fetchDeleteDictData(row.id);
    if (error) return;
    dictDataOnDeleted();
  };

  useEffect(() => {
    if (dictTypeData.length > 0 && !currentDictType) {
      setCurrentDictType(dictTypeData[0]);
      updateDictDataSearchParams({
        dictTypeId: dictTypeData[0].id,
        pageNum: 1,
        pageSize: 10
      } as never);
    }
  }, [dictTypeData]);

  useEffect(() => {
    if (currentDictType) {
      getDictData()
    }
  }, [currentDictType]);

  return (
    <div className="flex gap-4">
      <Card
        className="flex-[2]"
        title={"字典类型"}
        bodyStyle={{ padding: 10 }}
        headerExtraContent={
          <div>
            <Tooltip content={"添加字典类型"}>
              <Button
                theme="borderless"
                onClick={dictTypeHandleAdd}
                icon={<IconPlus />}
              ></Button>
            </Tooltip>
            <Tooltip content={"刷新"}>
              <Button
                theme="borderless"
                onClick={getDictTypeData}
                icon={<IconRefresh />}
              ></Button>
            </Tooltip>
          </div>
        }
      >
        <InputGroup className="flex flex-row">
          <Input placeholder="请输入字典类型名称" />
        </InputGroup>
        <Card className="mt-2" bodyStyle={{ padding: 10 }}>
          {dictTypeLoading ? (
            <Spin></Spin>
          ) : (
            dictTypeData.map((item) => (
              <div
                key={item.id}
                className="flex flex-row justify-between items-center"
              >
                <Tooltip
                  content={
                    <div>
                      <Text>{item.dictName}</Text>
                      <Text>{item.dictType}</Text>
                      <br />
                      <Text>{item.remark}</Text>
                    </div>
                  }
                >
                  <div
                    onClick={() => handleChange(item)}
                    className="cursor-pointer flex flex-row items-center"
                  >
                    <Text>{item.dictName}</Text>
                    <Text ellipsis className="max-w-[150px]">（{item.dictType}）</Text>
                  </div>
                </Tooltip>
                <div className="flex flex-row gap-1">
                  <Button onClick={() => dictTypeHandleEdit("id", item.id)}>
                    编辑
                  </Button>
                  <Popconfirm
                    title="确定是否要删除这个字典类型吗？"
                    content="此修改将不可逆"
                    position="bottom"
                    onConfirm={() => handleDelete(item.id)}
                    onCancel={() => {}}
                  >
                    <Button type="danger">删除</Button>
                  </Popconfirm>
                </div>
              </div>
            ))
          )}
        </Card>
      </Card>
      <Card
        className="flex-[4]"
        title={`${currentDictType?.dictName || "字典"}`}
        bodyStyle={{ padding: 10, height: "100%" }}
        headerExtraContent={
          <TableHeaderExtraOperation
            onAdd={dictDataHandleAdd}
            disabledDelete={dictDataCheckedRowKeys.length === 0}
            onRefresh={getDictData}
          />
        }
      >
        <Table
          loading={dictDataLoading}
          columns={dictDataColumns}
          dataSource={dictData}
          rowSelection={dictDataRowSelection}
          pagination={dictDataPagination}
          rowKey="id"
        />
      </Card>

      <DictTypeOperate
        operateType={dictTypeOperateType}
        rowData={dictTypeEditingData}
        visible={dictTypeVisible}
        onCancel={dictTypeCloseSideSheel}
        onConfirm={getDictTypeData}
        getData={getDictTypeData}
      />

      <DictDataOperate
        dictType={currentDictType?.dictType}
        dictTypeId={currentDictType?.id}
        operateType={dictDataOperateType}
        rowData={dictDataEditingData}
        visible={dictDataSideSheelVisible}
        onCancel={dictDataCloseSideSheel}
        onConfirm={getDictData}
        getData={getDictData}
      />
    </div>
  );
};

export default Dict;
