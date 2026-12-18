import React, { useRef } from 'react';
import { Button, Card, Form } from '@douyinfe/semi-ui';
import type { FormApi } from '@douyinfe/semi-ui/lib/es/form';

interface UserSearchProps {
  model: Api.System.SystemUserSearchParams;
  onReset: () => void;
  onSearch: (value: Api.System.SystemUserSearchParams) => void;
}

const UserSearch: React.FC<UserSearchProps> = ({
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
      <Form<Api.System.SystemUserSearchParams>
        getFormApi={(api) => (formRef.current = api)}
        initValues={model}
        layout="horizontal"
        labelPosition="left"
      >
        <div className='flex flex-wrap gap2'>
          {/* 用户名搜索 */}
          <Form.Input
            field="username"
            label="用户名"
            placeholder="请输入用户名"
            style={{ width: 240 }}
            showClear
          />

          {/* 昵称搜索 */}
          <Form.Input
            field="nickname"
            label="昵称"
            placeholder="请输入昵称"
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

export default UserSearch;
