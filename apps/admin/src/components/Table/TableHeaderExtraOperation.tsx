import React from 'react';
import { Button, Space, Popconfirm } from '@douyinfe/semi-ui';
import { IconPlus, IconDelete, IconDownload, IconRefresh } from '@douyinfe/semi-icons';

interface TableHeaderOperationProps {
  itemAlign?: 'start' | 'end' | 'center' | 'baseline' | 'stretch';
  disabledDelete?: boolean;
  disableAdd?: boolean;
  loading?: boolean;
  showAdd?: boolean;
  showDelete?: boolean;
  showExport?: boolean;
  columns?: any[]; // Adjust the type according to your NaiveUI.TableColumnCheck
  onAdd?: () => void;
  onDelete?: () => void;
  onRefresh?: () => void;
  onExport?: () => void;
  onColumnsChange?: (columns: any[]) => void;
  children?: React.ReactNode;
}

const TableHeaderOperation: React.FC<TableHeaderOperationProps> = ({
  showAdd = true,
  showDelete = true,
  showExport = false,
  disabledDelete = false,
  disableAdd = false,
  loading = false,
  onAdd,
  onDelete,
  onRefresh,
  onExport,
  children
}) => {

  const handleAdd = () => {
    onAdd?.();
  };

  const handleDelete = () => {
    onDelete?.();
  };

  const handleRefresh = () => {
    onRefresh?.();
  };

  const handleExport = () => {
    onExport?.();
  };

  return (
    <Space
      // align={itemAlign}
      wrap
      className="lt-sm:w-200px"
    >
      {React.Children.toArray(children).find(child =>
        React.isValidElement(child) && child.props.slot === 'prefix'
      )}

      {React.Children.toArray(children).find(child =>
        React.isValidElement(child) && !child.props.slot
      ) || (
        <>
          {showAdd && (
            <Button
              disabled={disableAdd}
              size="small"
              type="primary"
              theme="light"
              onClick={handleAdd}
              icon={<IconPlus />}
            >
              {'添加'}
            </Button>
          )}

          {showDelete && (
            <Popconfirm
              disabled={disabledDelete}
              title={'删除'}
              onConfirm={handleDelete}
            >
              <Button
                size="small"
                type="danger"
                theme="light"
                disabled={disabledDelete}
                icon={<IconDelete />}
              >
                批量删除
              </Button>
            </Popconfirm>
          )}

          {showExport && (
            <Button
              size="small"
              theme="light"
              onClick={handleExport}
              icon={<IconDownload />}
            >
              导出
            </Button>
          )}
        </>
      )}

      {React.Children.toArray(children).find(child =>
        React.isValidElement(child) && child.props.slot === 'after'
      )}

      <Button
        size="small"
        onClick={handleRefresh}
        icon={<IconRefresh className={loading ? 'animate-spin' : ''} />}
      >
        刷新
      </Button>

      {React.Children.toArray(children).find(child =>
        React.isValidElement(child) && child.props.slot === 'suffix'
      )}
    </Space>
  );
};

export default TableHeaderOperation;
