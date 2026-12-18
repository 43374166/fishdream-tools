import { SideSheet, Form, Button, Toast, Tag, Select } from "@douyinfe/semi-ui";
import { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import React from "react";
import { fetchAddDictData, fetchUpdateDictData } from "@/api/System";
import { TagColor } from "@douyinfe/semi-ui/lib/es/tag";

type Props = {
  getData?: () => unknown;
  visible: boolean;
  rowData?: Api.System.DictData | null;
  dictType?: string;
  dictTypeId?: CommonType.IdType;
  operateType: SemiUI.TableOperateType;
  onCancel?: () => void;
  onConfirm?: () => void;
};

type InitValues = Api.System.DictDataOperateParams;

const DictOperate = (props: Props) => {
  const [formApi, setFormApi] = React.useState<FormApi | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const listClass: {name: string, color: TagColor}[] = [
    {name: "default", color: "white"},
    {name: "primary", color: "blue"},
    {name: "warning", color: "orange"},
    {name: "danger", color: "red"},
    {name: "success", color: "green"},
  ]
  const createDefaultInitValues = (): InitValues => {
    return {
      isDefault: "N",
      dictSort: 0,
      dictLabel: "",
      dictValue: "",
      dictType: props.dictType ? props.dictType : "",
      listClass: "",
      cssClass: "",
      remark: "",
      id: "",
      dictTypeId: "",
    };
  };

  const initValues: InitValues = React.useMemo(() => {
    return createDefaultInitValues();
  }, [props.dictType]);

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
    setLoading(true);

    // request
    if (props.operateType === "add") {
      const {
        dictValue,
        remark,
        dictLabel,
        cssClass,
        listClass,
        isDefault,
        dictSort,
      } = formApi.getValues();
      const { error } = await fetchAddDictData({
        dictValue,
        dictTypeId: props.dictTypeId,
        remark,
        dictLabel,
        cssClass,
        isDefault,
        listClass,
        dictSort,
      });
      setLoading(false);
      if (error) return;
    }

    if (props.operateType === "edit") {
      const {
        id,
        dictValue,
        remark,
        dictLabel,
        cssClass,
        isDefault,
        listClass,
        dictSort,
      } = formApi.getValues();
      const { error } = await fetchUpdateDictData({
        id,
        dictTypeId: props.dictTypeId,
        dictValue,
        remark,
        dictLabel,
        cssClass,
        isDefault,
        listClass,
        dictSort,
      });
      setLoading(false);
      if (error) return;
    }

    Toast.success("操作成功");
    props.onCancel?.();
    props.getData?.();
  }

  const getFormApi = (formApi: FormApi) => {
    setFormApi(formApi);
  };

  // 监听props.visible变化
  React.useEffect(() => {
    handleUpdateInitValuesWhenEdit();
  }, [props.visible, props.rowData, props.operateType, initValues]);

  const renderSelectedItem = (optionNode: any) => {
    return <Tag size="large" type="solid" color={optionNode.color}>{optionNode.name}</Tag>
  };

  const renderCustomOption = (item: {name: string, color: TagColor}, _index: any) => {
    const optionStyle = {
      display: "flex",
      paddingLeft: 24,
      paddingTop: 10,
      paddingBottom: 10,
    };
    return (
      <Select.Option
        value={item.color}
        style={optionStyle}
        showTick={true}
        {...item}
        key={item.color}
      >
        <Tag size="large" type="solid" color={item.color}>{item.name}</Tag>
      </Select.Option>
    );
  };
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
          <Form.Input label="字典类型" field="dictType" disabled />
          <Form.Select
            label="样式回显"
            field="listClass"
            className="w-[100%]"
            renderSelectedItem={renderSelectedItem}
          >
            {listClass.map((item: any, index: any) => renderCustomOption(item, index))}
          </Form.Select>
          <Form.Input
            label="字典标签"
            field="dictLabel"
            rules={[{ required: true, message: "请输入字典名称" }]}
          />
          <Form.Input
            label="字典键值"
            field="dictValue"
            rules={[{ required: true, message: "请输入字典类型" }]}
          />
          <Form.Input label="CSS样式" field="cssClass" />
          <Form.InputNumber label="字典排序" field="dictSort" />
          <Form.RadioGroup
            label="是否默认"
            field="isDefault"
            options={[
              {
                label: "是",
                value: "Y",
              },
              {
                label: "否",
                value: "N",
              },
            ]}
          />
          <Form.TextArea rows={4} label="备注" field="remark" />
        </Form>
      </SideSheet>
    </div>
  );
};

export default DictOperate;
