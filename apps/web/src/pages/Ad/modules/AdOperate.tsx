import React from "react";
import { Button, Form, Image, SideSheet, Space, Toast, Typography } from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import FilePicker from "@/components/FilePicker";
import { fetchAddAd, fetchUpdateAd } from "@/api/Ad";

const { Text } = Typography;

interface AdOperateProps {
  visible: boolean;
  rowData?: Partial<Api.Ad.AdItem> | null;
  operateType: SemiUI.TableOperateType;
  /** 广告位选项（后端白名单） */
  positions: Api.Ad.AdPositionOption[];
  onCancel?: () => void;
  onConfirm?: () => void;
  getData?: () => unknown;
}

/** 状态选项：与后端 ad.StatusEnabled / StatusDisabled 对齐 */
const STATUS_OPTIONS = [
  { value: 1, label: "启用（客户端可见）" },
  { value: 0, label: "停用（不展示）" },
];

/**
 * 广告新增 / 编辑抽屉。
 *
 * 图片既可以直接粘贴 OBS / CDN 地址，也可以点「从文件库选择」在已上传的文件里挑，
 * 两条路径最终都只写一个 imageUrl 字段。
 */
const AdOperate: React.FC<AdOperateProps> = (props) => {
  const [formApi, setFormApi] = React.useState<FormApi<Api.Ad.AdOperateParams> | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [pickerVisible, setPickerVisible] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState("");

  const defaultPosition = props.positions[0]?.value || "app_banner";

  const createDefaultInitValues = React.useCallback(
    (): Api.Ad.AdOperateParams => ({
      id: undefined,
      title: "",
      imageUrl: "",
      linkUrl: "",
      position: defaultPosition,
      sort: 0,
      status: 1,
      startTime: "",
      endTime: "",
      remark: "",
    }),
    [defaultPosition]
  );

  const initValues = React.useMemo(
    () => createDefaultInitValues(),
    [createDefaultInitValues]
  );

  /** 打开抽屉时同步表单内容：新增用默认值，编辑用行数据 */
  const handleSyncValues = React.useCallback(() => {
    if (props.operateType === "add") {
      const defaults = createDefaultInitValues();
      formApi?.setValues(defaults);
      setPreviewUrl("");
      return;
    }

    if (props.operateType === "edit" && props.rowData) {
      const values: Api.Ad.AdOperateParams = {
        id: props.rowData.id,
        title: props.rowData.title ?? "",
        imageUrl: props.rowData.imageUrl ?? "",
        linkUrl: props.rowData.linkUrl ?? "",
        position: props.rowData.position ?? defaultPosition,
        sort: props.rowData.sort ?? 0,
        status: props.rowData.status ?? 1,
        startTime: props.rowData.startTime ?? "",
        endTime: props.rowData.endTime ?? "",
        remark: props.rowData.remark ?? "",
      };
      formApi?.setValues(values);
      setPreviewUrl(values.imageUrl ?? "");
    }
  }, [props.operateType, props.rowData, formApi, createDefaultInitValues, defaultPosition]);

  React.useEffect(() => {
    if (props.visible) {
      handleSyncValues();
    }
  }, [props.visible, handleSyncValues]);

  const handleSubmit = async () => {
    try {
      await formApi?.validate();
    } catch (error) {
      console.error("表单验证失败:", error);
      return;
    }

    const values = formApi?.getValues();
    if (!values) return;

    setLoading(true);
    const { error } =
      props.operateType === "add"
        ? await fetchAddAd(values)
        : await fetchUpdateAd(values.id ?? props.rowData?.id ?? "", values);
    setLoading(false);
    if (error) return;

    Toast.success(props.operateType === "add" ? "广告新增成功" : "广告保存成功");
    props.onCancel?.();
    props.onConfirm?.();
  };

  const handleCancel = () => {
    setLoading(false);
    props.onCancel?.();
  };

  return (
    <div>
      <SideSheet
        size="medium"
        title={props.operateType === "add" ? "新增广告" : "编辑广告"}
        onCancel={handleCancel}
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
        <Form<Api.Ad.AdOperateParams>
          initValues={initValues}
          getFormApi={setFormApi}
          labelPosition="left"
          labelAlign="left"
          labelWidth={100}
          onValueChange={(values) => setPreviewUrl(values.imageUrl || "")}
        >
          <Form.Input
            label="标题"
            field="title"
            placeholder="例如：鱼梦云存储上线"
            rules={[{ required: true, message: "请输入广告标题" }]}
          />

          <Form.Input
            label="图片地址"
            field="imageUrl"
            placeholder="https://… 或 /uploads/…"
            rules={[{ required: true, message: "请填写广告图片地址" }]}
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              margin: "0 0 16px 100px",
            }}
          >
            <Button size="small" onClick={() => setPickerVisible(true)}>
              从文件库选择
            </Button>
            {previewUrl ? (
              <Image
                src={previewUrl}
                width={132}
                height={74}
                style={{ objectFit: "cover", borderRadius: 6 }}
                preview
              />
            ) : (
              <Text type="tertiary">尚未填写图片地址</Text>
            )}
          </div>

          <Form.Input
            label="跳转链接"
            field="linkUrl"
            placeholder="https://…（留空表示点击不可跳转）"
          />

          <Form.Select
            label="广告位"
            field="position"
            placeholder="请选择广告位"
            optionList={props.positions.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
            rules={[{ required: true, message: "请选择广告位" }]}
          />

          <Form.InputNumber
            label="排序"
            field="sort"
            min={0}
            max={999999}
            placeholder="数字越小越靠前"
          />

          <Form.Select
            label="状态"
            field="status"
            optionList={STATUS_OPTIONS}
            rules={[{ required: true, message: "请选择状态" }]}
          />

          <Form.Input
            label="开始时间"
            field="startTime"
            placeholder="2026-09-27 12:00:00（留空 = 立即生效）"
          />

          <Form.Input
            label="结束时间"
            field="endTime"
            placeholder="2026-09-27 12:00:00（留空 = 长期有效）"
          />

          <Form.TextArea
            rows={3}
            label="备注"
            field="remark"
            placeholder="投放渠道、负责人等备注信息"
          />
        </Form>
      </SideSheet>

      <FilePicker
        visible={pickerVisible}
        multiple={false}
        type="image"
        title="选择广告图片"
        onCancel={() => setPickerVisible(false)}
        onConfirm={(files) => {
          const picked = files[0];
          setPickerVisible(false);
          if (!picked) return;
          formApi?.setValue("imageUrl", picked.url);
          setPreviewUrl(picked.url);
          Toast.success("已填入所选图片地址");
        }}
      />
    </div>
  );
};

export default AdOperate;
