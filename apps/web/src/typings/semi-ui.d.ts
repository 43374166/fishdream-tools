declare namespace SemiUI {
  type ThemeColor = 'default' | 'error' | 'primary' | 'info' | 'success' | 'warning';
  type Align = 'stretch' | 'baseline' | 'start' | 'end' | 'center' | 'flex-end' | 'flex-start';

  export type FlatResponseSuccessData<T = any, ResponseData = any> = {
    data: T;
    error: null;
    response: AxiosResponse<ResponseData>;
  };

  export type FlatResponseFailData<ResponseData = any> = {
    data: null;
    error: AxiosError<ResponseData>;
    response: AxiosResponse<ResponseData>;
  };

  type FlatResponseData<T = any, ResponseData = any> =
    | FlatResponseSuccessData<T, ResponseData>
    | FlatResponseFailData<ResponseData>;

  type DataTableBaseColumn<T> = import('@douyinfe/semi-ui').DataTableBaseColumn<T>;
  type DataTableExpandColumn<T> = import('@douyinfe/semi-ui').DataTableExpandColumn<T>;
  type DataTableSelectionColumn<T> = import('@douyinfe/semi-ui').DataTableSelectionColumn<T>;
  type TableColumnGroup<T> = import('@douyinfe/semi-ui/es/table/src/interface').TableColumnGroup<T>;
  type PaginationProps = import('@douyinfe/semi-ui').PaginationProps;
  type TableColumnCheck = import('../hooks/tables/useHookTable').TableColumnCheck;
  type TableDataWithIndex<T> = import('../hooks/tables/useHookTable').TableDataWithIndex<T>;
  type FlatResponseData<T> = FlatResponseData<T>;

  /**
   * the custom column key
   *
   * if you want to add a custom column, you should add a key to this type
   */
  type CustomColumnKey = 'operate';

  type SetTableColumnKey<C, T> = Omit<C, 'key'> & { key: keyof T | CustomColumnKey };

  type TableData = Api.Common.CommonRecord<object>;

  type TableColumnWithKey<T> = SetTableColumnKey<DataTableBaseColumn<T>, T> | SetTableColumnKey<TableColumnGroup<T>, T>;

  type TableColumn<T> = TableColumnWithKey<T> | DataTableSelectionColumn<T> | DataTableExpandColumn<T>;

  type TableApiFn<T = any, R = Api.Common.CommonSearchParams> = (
    params: R
  ) => Promise<FlatResponseData<Api.Common.PaginatingQueryRecord<T>>>;

  type TreeTableApiFn<T = any, R = Record<string, any>> = (params: R) => Promise<FlatResponseData<T[]>>;

  /**
   * the type of table operation
   *
   * - add: add table item
   * - edit: edit table item
   */
  type TableOperateType = 'add' | 'edit';

  type GetTableData<A extends TableApiFn> = A extends TableApiFn<infer T> ? T : never;

  type GetTreeTableData<A extends TreeTableApiFn> = A extends TreeTableApiFn<infer T> ? T : never;

  type NaiveTableConfig<A extends TableApiFn> = Pick<
    import('../hooks/tables/useHookTable').TableConfig<A, GetTableData<A>, TableColumn<TableDataWithIndex<GetTableData<A>>>>,
    'apiFn' | 'apiParams' | 'columns' | 'immediate'
  > & {
    /**
     * whether to display the total items count
     *
     * @default false
     */
    showTotal?: boolean;
  };

  type NaiveTreeTableConfig<A extends TreeTableApiFn> = Pick<
    import('../hooks/tables/useHookTable').TableConfig<A, GetTreeTableData<A>, TableColumn<TableDataWithIndex<GetTreeTableData<A>>>>,
    'apiFn' | 'apiParams' | 'columns' | 'immediate'
  >;

  type CodeMirrorLang = 'js' | 'json';
}
