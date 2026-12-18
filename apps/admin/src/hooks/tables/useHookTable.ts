import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import useLoading from "../useLoading";

// Utility function to deep clone objects
function jsonClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

type MaybePromise<T> = T | Promise<T>;
type ApiFn = (args: any) => Promise<unknown>;

type TableColumnCheck = {
  key: string;
  title: string | ((...args: any) => React.ReactNode);
  checked: boolean;
};

type TableDataWithIndex<T> = T & { index: number };

type TransformedData<T> = {
  data: TableDataWithIndex<T>[];
  total?: number;
};

type Transformer<T, Response> = (response: Response) => TransformedData<T>;

type TableConfig<A extends ApiFn, T, C> = {
  apiFn: A;
  apiParams?: Parameters<A>[0];
  transformer: Transformer<T, Awaited<ReturnType<A>>>;
  columns: () => C[];
  getColumnChecks: (columns: C[]) => TableColumnCheck[];
  getColumns: (columns: C[], checks: TableColumnCheck[]) => C[];
  /**
   * callback when response fetched
   *
   * @param transformed transformed data
   */
  onFetched?: (transformed: TransformedData<T>) => MaybePromise<void>;
  /**
   * whether to get data immediately
   *
   * @default false
   */
  immediate?: boolean;
};

export function useHookTable<A extends ApiFn, T, C>(config: TableConfig<A, T, C>) {
  const { loading, startLoading, endLoading } = useLoading();
  const [empty, setEmpty] = useState(false);
  const initialLoadRef = useRef(true);

  // Memoize config to prevent unnecessary recalculations
  const {
    apiFn,
    apiParams,
    transformer,
    immediate = false,
    getColumnChecks,
    getColumns,
    onFetched
  } = useMemo(() => config, [config]);

  // Stable initial params
  const initialParams = useMemo(() => jsonClone({ ...apiParams }), [apiParams]);

  const [searchParams, setSearchParams] = useState<NonNullable<Parameters<A>[0]>>(initialParams);
  const [allColumns, setAllColumns] = useState<C[]>(() => config.columns());
  const [data, setData] = useState<TableDataWithIndex<T>[]>([]);
  const [columnChecks, setColumnChecks] = useState<TableColumnCheck[]>(
    () => getColumnChecks(config.columns())
  );

  // Memoize columns based on checks
  const columns = useMemo(
    () => getColumns(allColumns, columnChecks),
    [allColumns, columnChecks, getColumns]
  );

  // Stable function that doesn't depend on changing dependencies
  const formatSearchParams = useCallback((params: Record<string, unknown>) => {
    const formattedParams: Record<string, unknown> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        formattedParams[key] = value;
      }
    });
    return formattedParams;
  }, []);

  // Stable API call function
  const fetchData = useCallback(async (params: Record<string, unknown>) => {
    startLoading();
    try {
      const formattedParams = formatSearchParams(params);
      const response = await apiFn(formattedParams);
      const transformed = transformer(response as Awaited<ReturnType<A>>);

      setData(transformed.data);
      setEmpty(transformed.data.length === 0);

      if (onFetched) {
        await onFetched(transformed);
      }
    } finally {
      endLoading();
    }
  }, [apiFn, transformer, onFetched, startLoading, endLoading, formatSearchParams]);

  const searchParamsRef = useRef(searchParams);

  useEffect(() => {
    searchParamsRef.current = searchParams; // ✅ 每次更新后存储最新值
    fetchData(searchParamsRef.current);
  }, [searchParams]);

  const getData = useCallback(() => {
    console.log('getData');
    return fetchData(searchParamsRef.current);
  }, [fetchData]);

  // Update search params without causing unnecessary rerenders
  // 修改 useHookTable 中的 updateSearchParams
  const updateSearchParams = useCallback(
    (params: Partial<Parameters<A>[0]>) => {
      setSearchParams(() => ({
        ...params,
      }));
    },
    [setSearchParams]
  );

  // Reset to initial params
  const resetSearchParams = useCallback(() => {
    setSearchParams(initialParams);
  }, [initialParams]);

  // Reload columns when needed
  const reloadColumns = useCallback(() => {
    const newColumns = config.columns();
    setAllColumns(newColumns);

    const checkMap = new Map(columnChecks.map(col => [col.key, col.checked]));
    const defaultChecks = getColumnChecks(newColumns);

    setColumnChecks(
      defaultChecks.map(col => ({
        ...col,
        checked: checkMap.get(col.key) ?? col.checked
      }))
    );
  }, [columnChecks, config, getColumnChecks]);

  // Initial data fetch
  useEffect(() => {
    if (immediate && initialLoadRef.current) {
      initialLoadRef.current = false;
      getData();
    }
  }, [getData, immediate]);

  return {
    loading,
    empty,
    data,
    columns,
    columnChecks,
    setColumnChecks,
    reloadColumns,
    getData,
    searchParams,
    setSearchParams,
    updateSearchParams,
    resetSearchParams
  };
}
