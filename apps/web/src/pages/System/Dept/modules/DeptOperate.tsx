import React from "react";
import { SideSheet, Form, Button, Space, Toast } from "@douyinfe/semi-ui";
import { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { fetchAddDept, fetchUpdateDept } from "@/api/System/system";

interface DeptOperateProps {
  getData?: () => unknown;
  visible: boolean;
  rowData?: Partial<Api.System.Dept> | null;
  operateType: "add" | "edit";
  onCancel?: () => void;
  onConfirm?: () => void;
  deptTree: any[];
}

const DeptOperate: React.FC<DeptOperateProps> = (props) => {
  const [formApi, setFormApi] = React.useState<FormApi<Api.System.DeptOperateParams> | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);

  const createDefaultInitValues = (): Api.System.DeptOperateParams => {
    return {
      id: undefined,
      parentId: 0,
      deptName: "",
      deptCode: "",
      orderNum: 0,
      leader: "",
      phone: "",
      email: "",
      status: "0",
      remark: ""
    };
  };

  const initValues = React.useMemo(() => {
    return createDefaultInitValues();
  }, []);

  const handleUpdateInitValuesWhenEdit = React.useCallback(() => {
    if (props.operateType === "add") {
      const defaultValues = createDefaultInitValues();
      Object.assign(initValues, defaultValues);
      formApi?.setValues(defaultValues);
      return;
    }

    if (props.operateType === "edit" && props.rowData) {
      Object.assign(initValues, props.rowData);
      formApi?.setValues(props.rowData);
    }
  }, [props.operateType, props.rowData, formApi]);

  const handleSubmit = async () => {
    try {
      await formApi?.validate();
      setLoading(true);

      const values = formApi?.getValues();
      if (!values) return;

      try {
        if (props.operateType === "add") {
          await fetchAddDept(values);
          Toast.success("部门添加成功");
        } else if (props.operateType === "edit") {
          await fetchUpdateDept(values);
          Toast.success("部门编辑成功");
        }

        setLoading(false);
        props.onCancel?.();
        props.onConfirm?.();
      } catch (error) {
        setLoading(false);
        Toast.error(props.operateType === "add" ? "部门添加失败" : "部门编辑失败");
        console.error('API调用失败:', error);
      }

    } catch (error) {
      setLoading(false);
      console.error('表单验证失败:', error);
    }
  };

  const getFormApi = (api: FormApi<Api.System.DeptOperateParams>) => {
    setFormApi(api);
  };

  React.useEffect(() => {
    if (props.visible) {
      handleUpdateInitValuesWhenEdit();
    }
  }, [props.visible, handleUpdateInitValuesWhenEdit]);

  const handleCancel = () => {
    setLoading(false);
    props.onCancel?.();
  };

  // 构建部门树选项
  const buildDeptOptions = (data: any[]): any[] => {
    return data.map(item => ({
      value: item.id,
      label: item.deptName,
      children: item.children ? buildDeptOptions(item.children) : []
    }));
  };

  const deptOptions = buildDeptOptions(props.deptTree);

  return (
    <div>
      <SideSheet
        size="medium"
        title={props.operateType === "add" ? "新增部门" : "编辑部门"}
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
        <Form<Api.System.DeptOperateParams>
          initValues={initValues}
          getFormApi={getFormApi}
          labelPosition="left"
          labelAlign="left"
          labelWidth={100}
        >
          <Form.Select
            label="上级部门"
            field="parentId"
            placeholder="请选择上级部门"
            optionList={[
              { value: 0, label: "顶级部门" },
              ...deptOptions
            ]}
            rules={[{ required: true, message: "请选择上级部门" }]}
          />

          <Form.Input
            label="部门名称"
            field="deptName"
            placeholder="请输入部门名称"
            rules={[{ required: true, message: "请输入部门名称" }]}
          />

          <Form.Input
            label="部门编码"
            field="deptCode"
            placeholder="请输入部门编码"
            rules={[{ required: true, message: "请输入部门编码" }]}
          />

          <Form.InputNumber
            label="排序"
            field="orderNum"
            placeholder="请输入排序"
            min={0}
            rules={[{ required: true, message: "请输入排序" }]}
          />

          <Form.Input
            label="负责人"
            field="leader"
            placeholder="请输入负责人"
          />

          <Form.Input
            label="联系电话"
            field="phone"
            placeholder="请输入联系电话"
          />

          <Form.Input
            label="邮箱"
            field="email"
            placeholder="请输入邮箱"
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
        </Form>
      </SideSheet>
    </div>
  );
};

export default DeptOperate;
