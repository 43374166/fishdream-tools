import { useCallback, useEffect, useState } from "react";
import useBoolean from "../useBoolean";
import { ColumnProps } from "@douyinfe/semi-ui/lib/es/table";
import { useHookTable } from "./useHookTable";
import { PaginationProps } from "@douyinfe/semi-ui/lib/es/pagination";
import { TableStateRowSelection } from "@douyinfe/semi-ui/lib/es/table/Table";
import React from "react";

function jsonClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

type TableData = SemiUI.TableData;
type GetTableData<A extends SemiUI.TableApiFn> = SemiUI.GetTableData<A>;

export const useTable = <A extends SemiUI.TableApiFn>(config: SemiUI.NaiveTableConfig<A>) => {
  const { apiFn, apiParams, immediate, showTotal = true } = config;

  const SELECTION_KEY = '__selection__';

  const EXPAND_KEY = '__expand__';

  const [checkedRowKeys, setCheckedRowKeys] = useState<(string | number)[]>([]);

  // 将分页状态提取到顶层，避免循环更新
  const [pagination, setPagination] = useState<PaginationProps>({
    currentPage: 1,
    pageSize: 10,
    showSizeChanger: true,
    pageSizeOpts: [10, 15, 20, 25, 30],
    ...(showTotal ? { showTotal: true } : {})
  });

  const {
    loading,
    empty,
    data,
    columns,
    columnChecks,
    reloadColumns,
    getData,
    searchParams,
    setSearchParams,
    updateSearchParams,
    resetSearchParams
  } = useHookTable<A, GetTableData<A>, ColumnProps<SemiUI.TableDataWithIndex<GetTableData<A>>>>({
    apiFn,
    apiParams: {
      ...apiParams,
      pageNum: pagination.currentPage,
      pageSize: pagination.pageSize
    },
    columns: config.columns,

    transformer: res => {
      const { rows: records = [], total = 0 } = res.data || {};
      const current = pagination.currentPage ?? 1;
      const pageSize = pagination.pageSize ?? 10;

      const recordsWithIndex = records.map((item, index) => ({
        ...item,
        index: (current - 1) * pageSize + index + 1
      }));

      return {
        data: recordsWithIndex,
        pageNum: current,
        pageSize,
        total
      };
    },
    getColumnChecks: cols => {
      const checks: SemiUI.TableColumnCheck[] = [];

      cols.forEach(column => {
        if (column.key) {
          checks.push({
            key: column.key as string,
            title: column.title as string,
            checked: true
          });
        } else if (column.type === 'selection') {
          checks.push({
            key: SELECTION_KEY,
            title: 'Check',
            checked: true
          });
        } else if (column.type === 'expand') {
          checks.push({
            key: EXPAND_KEY,
            title: 'Expand',
            checked: true
          });
        }
      });

      return checks;
    },
    getColumns: (cols, checks) => {
      const columnMap = new Map<string, ColumnProps<SemiUI.TableDataWithIndex<GetTableData<A>>>>();

      cols.forEach(column => {
        if (column.key) {
          columnMap.set(column.key as string, column);
        } else if (column.type === 'selection') {
          columnMap.set(SELECTION_KEY, column);
        } else if (column.type === 'expand') {
          columnMap.set(EXPAND_KEY, column);
        }
      });

      return checks
        .filter(item => item.checked)
        .map(check => columnMap.get(check.key) as ColumnProps<SemiUI.TableDataWithIndex<GetTableData<A>>>);
    },
    onFetched: async transformed => {
      const { total } = transformed;
      setPagination(prev => ({
        ...prev,
        total
      }));
    },
    immediate
  })

  // ✅ 修改分页处理函数，直接调用 updateSearchParams
  const handlePageChange = useCallback((page: number) => {
    setPagination(prev => ({
      ...prev,
      currentPage: page
    }))
    updateSearchParams({
      ...searchParams,
      pageNum: page,
      pageSize: pagination.pageSize
    });
  }, [updateSearchParams, pagination.pageSize, searchParams]); // 依赖明确

  const handlePageSizeChange = useCallback((pageSize: number) => {
    updateSearchParams({
      pageSize,
      pageNum: 1  // 重置页码
    });
  }, [updateSearchParams]);

  // 更新分页配置
  const updatedPagination = {
    ...pagination,
    onPageChange: handlePageChange,
    onPageSizeChange: handlePageSizeChange
  };

  const getDataByPage = useCallback(
    async (params?: Partial<Parameters<A>[0]>, pageNum: number = 1) => {
      const newPagination = { ...pagination, currentPage: pageNum, pageSize: pagination.pageSize ?? 10 };
      setPagination(newPagination);

      updateSearchParams({
        ...params,
        pageNum,
        pageSize: newPagination.pageSize
      });
    },
    [pagination, updateSearchParams]
  );

  const rowSelection: TableStateRowSelection = {
    onSelect: (_record, selected, selectedRows) => {
      setCheckedRowKeys(selected ? (selectedRows ?? []).map(item => item.id) : []);
    },
    onSelectAll: (selected, selectedRows) => {
      setCheckedRowKeys(selected ? (selectedRows ?? []).map(item => item.id) : []);
    }
  }

  return {
    loading,
    empty,
    data,
    columns,
    columnChecks,
    reloadColumns,
    pagination: updatedPagination,
    updatedPagination,
    getData,
    getDataByPage,
    searchParams,
    setSearchParams,
    updateSearchParams,
    resetSearchParams,
    rowSelection,
    checkedRowKeys,
  };
}

export const useTableOperate = <T extends TableData = TableData>(data: T[], getData: () => Promise<void>) => {
  const { bool: sideSheelVisible, setTrue: openSideSheel, setFalse: closeSideSheel } = useBoolean();
  const [operateType, setOperateType] = useState<SemiUI.TableOperateType>('add');
  const [editingData, setEditingData] = useState<T | null>(null);
  const [checkedRowKeys, setCheckedRowKeys] = useState<(string | number)[]>([]);

  const dataRef = React.useRef<T[]>(data);

  // 数据更新时同步到 Ref
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const handleAdd = useCallback(() => {
    setOperateType('add');
    openSideSheel();
  }, [openSideSheel]);

  const handleEdit = useCallback((field: keyof T, id: CommonType.IdType, dataEdit?: T[]) => {
    const editData = dataEdit || dataRef.current;
    setOperateType('edit');

    const findItem = editData.find(item => item[field] === id) || null;
    setEditingData(jsonClone(findItem));

    openSideSheel();
  }, [openSideSheel]);

  const onBatchDeleted = useCallback(async () => {
    setCheckedRowKeys([]);
    await getData();
  }, [getData]);

  const onDeleted = useCallback(async () => {
    await getData();
  }, [getData]);

  return {
    sideSheelVisible,
    openSideSheel,
    closeSideSheel,
    operateType,
    handleAdd,
    editingData,
    handleEdit,
    checkedRowKeys,
    setCheckedRowKeys,
    onBatchDeleted,
    onDeleted
  };
}
