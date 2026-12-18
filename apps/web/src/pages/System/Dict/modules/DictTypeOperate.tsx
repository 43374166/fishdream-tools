import { SideSheet, Form, Button, Toast } from "@douyinfe/semi-ui";
import { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import React from "react";
import { fetchAddDictType, fetchUpdateDictType } from "@/api/System";

type Props = {
  getData?: () => unknown;
  visible: boolean;
  rowData?: Api.System.DictType | null;
  operateType: SemiUI.TableOperateType;
  onCancel?: () => void;
  onConfirm?: () => void;
};

type InitValues = Api.System.DictTypeOperateParams;

const DictOperate = (props: Props) => {
  const [formApi, setFormApi] = React.useState<FormApi | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const createDefaultInitValues = (): InitValues => {
    return {
      id: "",
      dictName: "",
      dictType: "",
      remark: "",
    };
  };

  const initValues: InitValues = React.useMemo(() => {
    return createDefaultInitValues();
  }, []);

  const handleUpdateInitValuesWhenEdit = () => {
    if (props.operateType === "add") {
      Object.assign(initValues, createDefaultInitValues());
      return;
    }

    if (props.operateType === "edit" && props.rowData) {
      Object.assign(initValues, props.rowData);
    }
  };

  async function handleSubmit() {
    if (!formApi) return;
    await formApi.validate();
    setLoading(true)

    // request
    if (props.operateType === "add") {
      const { dictName, dictType, remark } = formApi.getValues();
      const { error } = await fetchAddDictType({ dictName, dictType, remark })
      if(error) return
    }

    if (props.operateType === "edit") {
      const { id, dictName, dictType, remark } = formApi.getValues()
      const { error } = await fetchUpdateDictType({ id, dictName, dictType, remark })
      if(error) return
    }

    Toast.success("操作成功");
    setLoading(false)
    props.onCancel?.()
    props.getData?.()
  }

  const getFormApi = (formApi: FormApi) => {
    setFormApi(formApi);
  };

  // 监听props.visible变化
  React.useEffect(() => {
    handleUpdateInitValuesWhenEdit();
  }, [props.visible, props.rowData, props.operateType, ]);

  return (
    <div>
      <SideSheet
        size="medium"
        title="字典类型"
        onCancel={props.onCancel}
        visible={props.visible}
        footer={
          <div>
            <Button
              onClick={() => {
                props.onCancel?.();
              }}
            >
              取消
            </Button>
            <Button
              type="primary"
              loading={loading}
              onClick={() => {
                handleSubmit();
              }}
            >
              确定
            </Button>
          </div>
        }
      >
        <Form initValues={initValues} getFormApi={getFormApi}>
          <Form.Input
            label="字典名称"
            field="dictName"
            rules={[{ required: true, message: "请输入字典名称" }]}
          />
          <Form.Input
            label="字典类型"
            field="dictType"
            rules={[{ required: true, message: "请输入字典类型" }]}
          />
          <Form.TextArea rows={4} label="备注" field="remark" />
        </Form>
      </SideSheet>
    </div>
  );
};

export default DictOperate;
