import React from "react";
import { SideSheet, Form, Button, Space, Toast } from "@douyinfe/semi-ui";
import { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { fetchUpdateSystemUserPassword } from "@/api/System/system";

interface UserChangePwdProps {
  visible: boolean;
  rowData?: Partial<Api.System.SystemUser> | null;
  onCancel?: () => void;
  onConfirm?: () => void;
}

interface ChangePasswordForm {
  id: CommonType.IdType;
  newPassword: string;
  confirmPassword: string;
}

const UserChangePwd: React.FC<UserChangePwdProps> = (props) => {
  const [formApi, setFormApi] = React.useState<FormApi<ChangePasswordForm> | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [newPassword, setNewPassword] = React.useState('');

  const createDefaultInitValues = (): ChangePasswordForm => {
    return {
      id: "",
      newPassword: "",
      confirmPassword: ""
    };
  };

  const initValues = React.useMemo(() => {
    return createDefaultInitValues();
  }, []);

  const handleSubmit = async () => {
    console.log(formApi?.getValues());

    try {
      await formApi?.validate();
      setLoading(true);

      const values = formApi?.getValues();
      if (!values) return;

      try {
        const { error } = await fetchUpdateSystemUserPassword({
          id: values.id,
          newPassword: values.newPassword
        });

        if (error) {
          return;
        }

        Toast.success("密码修改成功");
        setLoading(false);
        props.onCancel?.();
        props.onConfirm?.();

        // 重置表单
        formApi?.setValues(createDefaultInitValues());
      } catch (error) {
        setLoading(false);
        Toast.error("修改密码失败");
        console.error('API调用失败:', error);
      }

    } catch (error) {
      setLoading(false);
      console.error('表单验证失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const getFormApi = (api: FormApi<ChangePasswordForm>) => {
    setFormApi(api);
  };

  const handleCancel = () => {
    setLoading(false);
    props.onCancel?.();
    // 重置表单
    formApi?.setValues(createDefaultInitValues());
  };

  const handlePwdChange = (value: string) => {
    setNewPassword(value);
  }

    React.useEffect(() => {
      if (props.visible) {
        formApi?.setValue('id', props.rowData?.id)
      }
    }, [formApi, props.rowData?.id, props.visible]);

  return (
    <div>
      <SideSheet
        size="small"
        title="修改密码"
        onCancel={handleCancel}
        visible={props.visible}
        closable
        keepDOM
        width={800}
        footer={
          <Space>
            <Button onClick={handleCancel}>取消</Button>
            <Button type="primary" loading={loading} onClick={handleSubmit}>
              确定
            </Button>
          </Space>
        }
      >
        <Form<ChangePasswordForm>
          initValues={initValues}
          getFormApi={getFormApi}
          labelPosition="left"
          labelAlign="right"
          labelWidth={100}
        >
          {/* 用户信息显示 - 使用输入框形式 */}
          {props.rowData && (
            <>
              <Form.Input
                label="用户名"
                field="username"
                initValue={props.rowData.username}
                disabled
                placeholder="-"
              />
              <Form.Input
                label="昵称"
                field="nickname"
                initValue={props.rowData.nickname || '-'}
                disabled
                placeholder="-"
              />
              <Form.Input
                label="角色"
                field="roles"
                initValue={(props.rowData.roles as Api.System.Role)?.roleName || '-'}
                disabled
                placeholder="-"
              />
            </>
          )}

          <Form.Input
            label="新密码"
            field="newPassword"
            mode="password"
            placeholder="请输入新密码"
            onChange={handlePwdChange}
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '密码长度不能少于6位' }
            ]}
          />

          <Form.Input
            label="确认密码"
            field="confirmPassword"
            mode="password"
            placeholder="请再次输入新密码"
            rules={[
              { required: true, message: '请确认新密码' },
              {
                validator: (_rule, value) => {
                  return value === newPassword;
                },
                message: '两次输入的密码不一致'
              }
            ]}
          />

          <div style={{ marginTop: '16px', padding: '12px', backgroundColor: 'var(--semi-color-fill-0)', borderRadius: '6px' }}>
            <div style={{ fontSize: '12px', color: 'var(--semi-color-text-2)' }}>
              <div style={{ marginBottom: '4px' }}>密码要求：</div>
              <div>• 长度至少6位</div>
              <div>• 新密码与确认密码必须一致</div>
            </div>
          </div>
        </Form>
      </SideSheet>
    </div>
  );
};

export default UserChangePwd;
