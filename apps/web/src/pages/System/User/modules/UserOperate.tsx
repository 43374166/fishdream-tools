import React from "react";
import { SideSheet, Form, Button, Space, Toast } from "@douyinfe/semi-ui";
import { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { fetchAddSystemUser, fetchUpdateSystemUser, fetchGetAllRoles } from "@/api/System/system";
import DictSelect from "@/components/Common/DictSelect";

interface UserOperateProps {
  getData?: () => unknown;
  visible: boolean;
  rowData?: Partial<Api.System.SystemUser> | null;
  operateType: "add" | "edit";
  onCancel?: () => void;
  onConfirm?: () => void;
}

const UserOperate: React.FC<UserOperateProps> = (props) => {
  const [formApi, setFormApi] = React.useState<FormApi<Api.System.SystemUserOperateParams> | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [allRoles, setAllRoles] = React.useState<Api.System.Role[]>([]);

  const createDefaultInitValues = (): Api.System.SystemUserOperateParams => {
    return {
      password: "",
      username: "",
      nickname: "",
      email: "",
      phone: "",
      status: "0",
      remark: "",
      roleId: ""
    };
  };

  const initValues = React.useMemo(() => {
    return createDefaultInitValues();
  }, []);

  const handleUpdateInitValuesWhenEdit = React.useCallback(async () => {
    if (props.operateType === "add") {
      const defaultValues = createDefaultInitValues();
      Object.assign(initValues, defaultValues);
      formApi?.setValues(defaultValues);
      return;
    }

    if (props.operateType === "edit" && props.rowData) {
      const editData = { ...props.rowData, password: "" };
      editData.changeType(['status', 'gender'], 'string')
      Object.assign(initValues, editData);
      formApi?.setValues(editData);
    }
  }, [props.operateType, props.rowData, initValues, formApi]);

  const handleSubmit = async () => {
    try {
      await formApi?.validate();
      setLoading(true);

      const values = formApi?.getValues();
      if (!values) return;

      try {
        if (props.operateType === "add") {
          const { error } = await fetchAddSystemUser(values);
          if(error) return;
          Toast.success("用户添加成功");
        } else if (props.operateType === "edit") {
          const { error } = await fetchUpdateSystemUser({...props.rowData, ...values});
          if(error) return;
          Toast.success("用户编辑成功");
        }

        setLoading(false);
        props.onCancel?.();
        props.onConfirm?.();
      } catch (error) {
        setLoading(false);
        Toast.error(props.operateType === "add" ? "用户添加失败" : "用户编辑失败");
        console.error('API调用失败:', error);
      }
    } catch (error) {
      setLoading(false);
      console.error('表单验证失败:', error);
    }finally {
      setLoading(false);
    }
  };

  const getFormApi = (api: FormApi<Api.System.SystemUserOperateParams>) => {
    setFormApi(api);
  };

  // 加载所有角色
  const loadAllRoles = React.useCallback(async () => {
    try {
      const { data: roles } = await fetchGetAllRoles();
      setAllRoles(roles || []);
    } catch (error) {
      console.error('获取角色列表失败:', error);
    }
  }, []);

  React.useEffect(() => {
    if (props.visible) {
      handleUpdateInitValuesWhenEdit();
      loadAllRoles();
    }
  }, [props.visible, handleUpdateInitValuesWhenEdit, loadAllRoles]);

  const handleCancel = () => {
    setLoading(false);
    props.onCancel?.();
  };

  return (
    <div>
      <SideSheet
        size="medium"
        title={props.operateType === "add" ? "新增用户" : "编辑用户"}
        onCancel={props.onCancel}
        visible={props.visible}
        closable
        keepDOM
        footer={
          <Space>
            <Button onClick={handleCancel}>取消</Button>
            <Button type="primary" loading={loading} onClick={handleSubmit}>
              确定
            </Button>
          </Space>
        }
      >
        <Form<Api.System.SystemUserOperateParams>
          initValues={initValues}
          getFormApi={getFormApi}
          labelPosition="left"
          labelAlign="left"
          labelWidth={100}
        >
          <Form.Input
            label="用户名"
            field="username"
            placeholder="请输入用户名"
            rules={[{ required: true, message: "请输入用户名" }]}
          />

          {props.operateType === "add" && (
            <Form.Input
              label="密码"
              field="password"
              type="password"
              placeholder="请输入密码"
              rules={[{ required: true, message: "请输入密码" }]}
            />
          )}

          <Form.Input
            label="昵称"
            field="nickname"
            placeholder="请输入昵称"
            rules={[{ required: true, message: "请输入昵称" }]}
          />

          <Form.Input
            label="邮箱"
            field="email"
            placeholder="请输入邮箱"
            rules={[
              { required: false, message: "请输入邮箱" },
              { type: "email", message: "请输入正确的邮箱格式" }
            ]}
          />

          <Form.Input
            label="手机号"
            field="phone"
            placeholder="请输入手机号"
            rules={[{ required: false, message: "请输入手机号" }]}
          />

          <DictSelect
            label="性别"
            field="gender"
            placeholder="请选择性别"
            dictCode="sys_user_sex"
            rules={[{ required: true, message: "请选择性别" }]}
          />

          <Form.Select
            label="状态"
            field="status"
            placeholder="请选择状态"
            optionList={[
              { value: "0", label: "正常" },
              { value: "1", label: "停用" }
            ]}
            rules={[{ required: true, message: "请选择状态" }]}
          />

          <Form.TextArea
            label="备注"
            field="remark"
            placeholder="请输入备注"
            rows={3}
          />

          <Form.Select
            label="角色"
            field="roleId"
            placeholder="请选择角色"
            rules={[{ required: true, message: "请选择角色" }]}
            optionList={allRoles.map(role => ({
              value: role.roleId,
              label: `${role.roleName} (${role.roleKey})`
            }))}
          />
        </Form>
      </SideSheet>
    </div>
  );
};

export default UserOperate;
