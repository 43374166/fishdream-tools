import React, { useRef } from 'react';
import { Button, Card, Form } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form';

interface RoleSearchProps {
  model: Api.System.RoleSearchParams;
  onReset: () => void;
  onSearch: (value: Api.System.RoleSearchParams) => void;
}

const RoleSearch: React.FC<RoleSearchProps> = ({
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
      <Form<Api.System.RoleSearchParams>
        getFormApi={(api) => (formRef.current = api)}
        initValues={model}
        layout="horizontal"
        labelPosition="left"
      >
        <div className='flex flex-wrap gap2'>
          {/* 角色名称搜索 */}
          <Form.Input
            field="roleName"
            label="角色名称"
            placeholder="请输入角色名称"
            style={{ width: 240 }}
            showClear
          />

          {/* 角色标识搜索 */}
          <Form.Input
            field="roleKey"
            label="角色标识"
            placeholder="请输入角色标识"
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

export default RoleSearch;