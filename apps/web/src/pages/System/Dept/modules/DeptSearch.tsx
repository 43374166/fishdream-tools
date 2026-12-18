import React, { useRef } from 'react';
import { Button, Card, Form } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form';

interface DeptSearchProps {
  model: Api.System.DeptSearchParams;
  onReset: () => void;
  onSearch: (value: Api.System.DeptSearchParams) => void;
}

const DeptSearch: React.FC<DeptSearchProps> = ({
  model,
  onReset,
  onSearch,
}) => {
  const formRef = useRef<FormApi>();

  /**
   * 重置表单
   */
  const handleReset = () => {
    formRef.current?.reset();
    onReset();
  };

  /**
   * 执行搜索
   */
  const handleSearch = async () => {
    try {
      await formRef.current?.validate();
      onSearch(formRef.current?.getValues());
    } catch (error) {
      console.error('表单验证失败:', error);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Form<Api.System.DeptSearchParams>
        getFormApi={(api) => (formRef.current = api)}
        initValues={model}
        layout="horizontal"
        labelPosition="left"
      >
        <div className='flex flex-wrap gap2'>
          {/* 部门名称搜索 */}
          <Form.Input
            field="deptName"
            label="部门名称"
            placeholder="请输入部门名称"
            style={{ width: 240 }}
            showClear
          />

          {/* 部门编码搜索 */}
          <Form.Input
            field="deptCode"
            label="部门编码"
            placeholder="请输入部门编码"
            style={{ width: 240 }}
            showClear
          />

          {/* 操作按钮 */}
          <div style={{ display: 'flex', gap: 8 }}>
            <Button type="primary" onClick={handleSearch}>
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </div>
        </div>
      </Form>
    </Card>
  );
};

export default DeptSearch;
