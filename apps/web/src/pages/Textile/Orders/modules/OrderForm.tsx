import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Form,
  ImagePreview,
  SideSheet,
  Tabs,
  TabPane,
  Toast,
} from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import type { FileItem } from "@douyinfe/semi-ui/lib/es/upload";
import {
  IconDelete,
  IconEyeOpened,
  IconUpload,
} from "@douyinfe/semi-icons";
import dayjs from "dayjs";
import { fetchAddFactoryOrder, fetchUpdateFactoryOrder } from "@/api/Order";
import { getToken } from "@/utils/storage";
import Formula from "./Formula";
import {
  joinEmployeeIds,
  parseEmployeeIds,
  suggestCopyOrderNo,
} from "@/utils/textile";

export type OrderOperateType = "add" | "edit" | "copy";

type InitValues = Api.FactoryOrders.FactoryOrdersOperateParams & {
  employeeIds?: Array<number | string>;
  image?: any[];
  images?: string;
  startTime?: any;
  endTime?: any;
};

type Props = {
  visible: boolean;
  operateType: OrderOperateType;
  rowData?: Api.FactoryOrders.FactoryOrders | null;
  staff: Api.Textile.Staff[];
  isMobile: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** 保存成功后回传后端返回的订单（新增/编辑都可用） */
  onSaved?: (order?: Api.FactoryOrders.FactoryOrders) => void;
};

function parseImageList(raw?: string | null): any[] {
  if (!raw) return [];
  return String(raw)
    .split("转接-转接")
    .map((item, index) => {
      try {
        const parsed = JSON.parse(item);
        return {
          uid: parsed.uid || `image-${index}`,
          name: parsed.name || parsed.filename || `图片${index + 1}`,
          status: "success",
          url: parsed.url,
          response: parsed,
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function serializeFiles(files?: FileItem[] | any[]): string {
  if (!files?.length) return "";
  return files
    .map((file: any) => {
      const payload = {
        uid: file.uid,
        name: file.name,
        status: "success",
        url: file.url || file.response?.url,
        response: file.response || file,
      };
      return JSON.stringify(payload);
    })
    .join("转接-转接");
}

function toDate(value?: string | Date | null): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  const normalized = String(value).replace(" ", "T");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const DictOperate: React.FC<Props> = (props) => {
  const { visible, operateType, rowData, staff, isMobile } = props;
  const [formApi, setFormApi] = useState<FormApi<InitValues> | null>(null);
  const [loading, setLoading] = useState(false);
  const [imagesText, setImagesText] = useState("");
  const [previewVisible, setPreviewVisible] = useState(false);

  const createDefaultValues = useCallback((): InitValues => {
    return {
      id: undefined,
      orderNo: "",
      totalCount: "",
      model: undefined,
      warpCount: null,
      warpWeight: null,
      warpSets: null,
      singleSetTime: "",
      startupDays: null,
      multiSetTime: "",
      weftWeight: "",
      specification: "",
      batchNo: "",
      twistDirection: "",
      spindleSpeed: null,
      twist: null,
      drawRatio: null,
      feedRoller: "",
      twistI: "",
      windingI: "",
      spandexDenier: null,
      nylonDenier: null,
      nylonBatchNo: "",
      nylonTubeColor: "",
      nylonTwistDirection: "",
      spandexBatchNo: "",
      spandexTubeColor: "",
      aluminumTubeSize: "",
      downTubeCounter: "",
      finishedRollWeight: null,
      setTimer: "",
      guidePosition: "",
      finishedTubeColor: "",
      startTime: undefined,
      endTime: undefined,
      dailyOutput: "",
      monthlyOutput: "",
      standardLength: 9000,
      weightConversion: 1000,
      comprehensiveDenier: "",
      outputSpeed: "",
      remark: "",
      timeDays: 1440,
      timeMonths: null,
      a1: null,
      a2: null,
      a3: null,
      a4: null,
      b1: null,
      b2: null,
      b3: null,
      b4: null,
      c1: null,
      c2: null,
      c3: null,
      c4: null,
      employeeIds: [],
      images: "",
      image: [],
    };
  }, []);

  const initValues = useMemo(() => createDefaultValues(), [createDefaultValues]);

  const staffOptions = useMemo(
    () =>
      staff.map((item) => ({
        value: item.id as number,
        label: item.employeeNo ? `${item.name} · ${item.employeeNo}` : item.name,
        otherKey: item.status === 0 ? 0 : 1,
      })),
    [staff]
  );

  useEffect(() => {
    if (!visible || !formApi) return;

    const defaults = createDefaultValues();

    if ((operateType === "edit" || operateType === "copy") && rowData) {
      const values: InitValues = {
        ...defaults,
        ...rowData,
        employeeIds: parseEmployeeIds(rowData.employeeIds),
        image: parseImageList(rowData.images),
        images: rowData.images || "",
        startTime: toDate(rowData.startTime),
        endTime: toDate(rowData.endTime),
        id: operateType === "edit" ? rowData.id : undefined,
      };
      if (operateType === "copy") {
        values.orderNo = suggestCopyOrderNo(rowData.orderNo);
        values.id = undefined;
      }
      setImagesText(rowData.images || "");
      formApi.setValues(values as any, { isOverride: true });
    } else {
      setImagesText("");
      formApi.setValues(defaults as any, { isOverride: true });
    }

    setLoading(false);
  }, [visible, operateType, rowData, formApi, createDefaultValues]);

  const handleSubmit = async () => {
    try {
      await formApi?.validate();
      setLoading(true);

      const values = formApi?.getValues();
      if (!values) return;

      const payload: any = {
        ...values,
        employeeIds: joinEmployeeIds(values.employeeIds as any),
        images: imagesText,
        startTime: values.startTime
          ? dayjs(values.startTime).format("YYYY-MM-DD HH:mm:ss")
          : "",
        endTime: values.endTime
          ? dayjs(values.endTime).format("YYYY-MM-DD HH:mm:ss")
          : "",
        expectedEndTime: rowData?.expectedEndTime || "",
        id: operateType === "edit" ? rowData?.id : undefined,
      };
      // Upload 的 fileList 只用于界面展示，不提交给后端
      delete payload.image;

      const result =
        operateType === "edit"
          ? await fetchUpdateFactoryOrder(payload)
          : await fetchAddFactoryOrder(payload);

      if (result.error) {
        Toast.error(result.error.message || "保存失败");
        return;
      }

      Toast.success(operateType === "edit" ? "订单已更新" : "订单已创建");
      props.onSaved?.(
        result.data as unknown as Api.FactoryOrders.FactoryOrders | undefined
      );
      props.onCancel?.();
      props.onConfirm?.();
    } catch (error: any) {
      if (error?.length) {
        Toast.warning("请先完善必填项");
      }
    } finally {
      setLoading(false);
    }
  };

  function handleSuccess(responseBody: any) {
    if (responseBody?.code !== 200) return;
    const data = responseBody.data;
    const next = imagesText
      ? `${imagesText}转接-转接${JSON.stringify(data)}`
      : JSON.stringify(data);
    setImagesText(next);
    formApi?.setValue("images", next);
  }

  function handleRemove(_file: any, fileList: any[]) {
    const next = serializeFiles(fileList);
    setImagesText(next);
    formApi?.setValue("images", next);
  }

  const previewSources = useMemo(
    () => parseImageList(imagesText).map((item) => item.url).filter(Boolean),
    [imagesText]
  );

  const renderFileOperation = (fileItem: { onRemove: () => void }) => (
    <div style={{ display: "flex", columnGap: 4, padding: "0 6px" }}>
      <Button
        icon={<IconEyeOpened />}
        type="tertiary"
        theme="borderless"
        size="small"
        onClick={() => setPreviewVisible(true)}
      />
      <Button
        icon={<IconDelete />}
        type="tertiary"
        theme="borderless"
        size="small"
        onClick={fileItem.onRemove}
      />
    </div>
  );

  const title =
    operateType === "edit"
      ? "编辑订单"
      : operateType === "copy"
        ? "复制订单"
        : "新增订单";

  const uploadAction = `${import.meta.env.VITE_APP_BASE_API}/order/upload-file`;

  return (
    <SideSheet
      visible={visible}
      onCancel={props.onCancel}
      title={
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 800 }}>{title}</span>
          {operateType === "copy" && (
            <span style={{ fontSize: 10.5, color: "var(--tx-muted)", fontWeight: 400 }}>
              已复制原单全部数据，请确认订单编号
            </span>
          )}
        </div>
      }
      width={isMobile ? "100%" : 760}
      placement="right"
      footer={
        <div className="tx-form-footer">
          <span className="tx-form-footer__hint">
            {operateType === "edit"
              ? `订单 ID：${rowData?.id ?? ""}`
              : "保存后自动计算台日产量、预计下机时间等工艺字段"}
          </span>
          <div className="tx-form-footer__btns">
            <Button onClick={props.onCancel} style={{ borderRadius: 10 }}>
              取消
            </Button>
            <Button
              type="primary"
              theme="solid"
              loading={loading}
              onClick={handleSubmit}
              style={{ borderRadius: 10, minWidth: 104 }}
            >
              {operateType === "edit" ? "保存修改" : "创建订单"}
            </Button>
          </div>
        </div>
      }
    >
      <Form<InitValues>
        initValues={initValues}
        getFormApi={(api) => setFormApi(api)}
        labelPosition={isMobile ? "top" : "left"}
        labelAlign="left"
        labelWidth={isMobile ? "auto" : 118}
      >
        <Tabs type="line" className="tx-form-tabs">
          <TabPane tab="订单信息" itemKey="order">
            <div className="tx-form-card">
              <div className="tx-form-section-title">订单主信息</div>
              <div className="tx-form-grid">
                <div className="tx-form-grid--full">
                  <Form.Input
                    label="订单编号"
                    field="orderNo"
                    placeholder="请输入订单编号"
                    rules={[{ required: true, message: "请输入订单编号" }]}
                  />
                </div>
                <Form.Input
                  label="原料总数"
                  field="totalCount"
                  placeholder="如 25.4KG"
                />
                <Form.Input
                  label="规格"
                  field="specification"
                  placeholder="如 2050/24F"
                />
                <Form.Input label="批号" field="batchNo" placeholder="请输入批号" />
                <Form.Input
                  label="纬纱重量"
                  field="weftWeight"
                  placeholder="请输入纬纱重量"
                />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">原料明细</div>
              <div className="tx-form-grid">
                <Form.Input
                  label="锦纶批号"
                  field="nylonBatchNo"
                  placeholder="请输入锦纶批号"
                />
                <Form.Input
                  label="锦纶纸管颜色"
                  field="nylonTubeColor"
                  placeholder="请输入锦纶纸管颜色"
                />
                <Form.Input
                  label="锦纶捻向"
                  field="nylonTwistDirection"
                  placeholder="请输入锦纶捻向"
                />
                <Form.Input
                  label="氨纶批号"
                  field="spandexBatchNo"
                  placeholder="请输入氨纶批号"
                />
                <Form.Input
                  label="氨纶纸管颜色"
                  field="spandexTubeColor"
                  placeholder="请输入氨纶纸管颜色"
                />
                <Form.Input
                  label="铝管尺寸"
                  field="aluminumTubeSize"
                  placeholder="请输入铝管尺寸"
                />
                <Form.Input
                  label="导丝器位置"
                  field="guidePosition"
                  placeholder="请输入导丝器位置"
                />
                <Form.Input
                  label="成品纸管颜色"
                  field="finishedTubeColor"
                  placeholder="请输入成品纸管颜色"
                />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">分配员工</div>
              <Form.Select
                field="employeeIds"
                label="订单人员"
                multiple
                filter
                maxTagCount={isMobile ? 2 : 4}
                placeholder={
                  staffOptions.length
                    ? "选择参与该订单的员工（可多选）"
                    : "暂无员工，请先到「人员添加」创建"
                }
                optionList={staffOptions}
                style={{ width: "100%" }}
              />
              {!staffOptions.length && (
                <div className="tx-upload-hint">
                  没有可选人员。先到「人员添加」录入员工后，订单和机台都可以直接分配。
                </div>
              )}
            </div>
          </TabPane>

          <TabPane tab="工艺参数" itemKey="process">
            <div className="tx-form-card">
              <div className="tx-form-section-title">机型与经纱</div>
              <div className="tx-form-grid">
                <Form.Select
                  className="w-full"
                  label="机型"
                  field="model"
                  placeholder="请选择机型"
                  optionList={[
                    { value: 216, label: "216 机型" },
                    { value: 234, label: "234 机型" },
                    { value: 320, label: "320 机型" },
                  ]}
                  style={{ width: "100%" }}
                />
                <Form.InputNumber
                  label="经纱克重"
                  field="warpWeight"
                  placeholder="请输入经纱克重"
                />
                <Form.InputNumber
                  label="经纱个数"
                  field="warpCount"
                  placeholder="请输入经纱个数"
                />
                <Form.InputNumber
                  label="经纱付数"
                  field="warpSets"
                  placeholder="请输入经纱付数"
                />
                <Form.InputNumber
                  label="单经开机消耗天数"
                  field="startupDays"
                  placeholder="请输入天数"
                />
                <Form.InputNumber
                  label="成品卷重"
                  field="finishedRollWeight"
                  placeholder="请输入成品卷重"
                />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">转速与捻度</div>
              <div className="tx-form-grid">
                <Form.Select
                  label="捻向"
                  field="twistDirection"
                  placeholder="请选择捻向"
                  optionList={[
                    { value: "s", label: "S 捻向" },
                    { value: "z", label: "Z 捻向" },
                  ]}
                  style={{ width: "100%" }}
                />
                <Form.InputNumber
                  label="锭速"
                  field="spindleSpeed"
                  placeholder="请输入锭速"
                />
                <Form.InputNumber
                  label="捻度"
                  field="twist"
                  placeholder="请输入捻度"
                  max={2000}
                  min={200}
                />
                <Form.InputNumber
                  label="拉比"
                  field="drawRatio"
                  placeholder="请输入拉比"
                  max={3.5}
                  min={2.6}
                />
                <Form.InputNumber
                  label="氨纶纤度"
                  field="spandexDenier"
                  placeholder="请输入氨纶纤度"
                />
                <Form.InputNumber
                  label="锦纶纤度"
                  field="nylonDenier"
                  placeholder="请输入锦纶纤度"
                />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">齿轮组合</div>
              <div className="tx-upload-hint" style={{ marginBottom: 4 }}>A1 - A4</div>
              <div className="tx-gear-grid">
                <Form.InputNumber label="A1" field="a1" placeholder="A1" />
                <Form.InputNumber label="A2" field="a2" placeholder="A2" />
                <Form.InputNumber label="A3" field="a3" placeholder="A3" />
                <Form.InputNumber label="A4" field="a4" placeholder="A4" />
              </div>
              <div className="tx-upload-hint" style={{ margin: "8px 0 4px" }}>B1 - B4</div>
              <div className="tx-gear-grid">
                <Form.InputNumber label="B1" field="b1" placeholder="B1" />
                <Form.InputNumber label="B2" field="b2" placeholder="B2" />
                <Form.InputNumber label="B3" field="b3" placeholder="B3" />
                <Form.InputNumber label="B4" field="b4" placeholder="B4" />
              </div>
              <div className="tx-upload-hint" style={{ margin: "8px 0 4px" }}>C1 - C4</div>
              <div className="tx-gear-grid">
                <Form.InputNumber label="C1" field="c1" placeholder="C1" />
                <Form.InputNumber label="C2" field="c2" placeholder="C2" />
                <Form.InputNumber label="C3" field="c3" placeholder="C3" />
                <Form.InputNumber label="C4" field="c4" placeholder="C4" />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">系统计算字段</div>
              <div className="tx-form-grid">
                <Form.InputNumber
                  label="标准长度"
                  disabled
                  field="standardLength"
                  placeholder="标准长度"
                />
                <Form.InputNumber
                  label="重量换算"
                  disabled
                  field="weightConversion"
                  placeholder="重量换算"
                />
                <Form.InputNumber
                  label="时间天数(分)"
                  disabled
                  field="timeDays"
                  placeholder="时间天数"
                />
                <Form.Select
                  label="时间月数"
                  field="timeMonths"
                  placeholder="请选择时间月数"
                  optionList={[
                    { value: 28, label: "28 天" },
                    { value: 30, label: "30 天" },
                    { value: 31, label: "31 天" },
                  ]}
                  style={{ width: "100%" }}
                />
              </div>
            </div>
          </TabPane>

          <TabPane tab="时间与图片" itemKey="other">
            <div className="tx-form-card">
              <div className="tx-form-section-title">上机时间</div>
              <div className="tx-form-grid">
                <Form.DatePicker
                  label="上机时间"
                  type="dateTime"
                  field="startTime"
                  format="yyyy-MM-dd HH:mm:ss"
                  placeholder="请选择上机时间"
                  style={{ width: "100%" }}
                />
                <Form.DatePicker
                  label="预计下机时间"
                  type="dateTime"
                  field="expectedEndTime"
                  disabled
                  placeholder="保存后自动计算"
                  style={{ width: "100%" }}
                />
                <Form.DatePicker
                  label="实际下机时间"
                  type="dateTime"
                  field="endTime"
                  format="yyyy-MM-dd HH:mm:ss"
                  placeholder="请选择实际下机时间"
                  style={{ width: "100%" }}
                />
              </div>
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">备注</div>
              <Form.TextArea
                rows={4}
                label="备注"
                field="remark"
                placeholder="请输入备注"
              />
            </div>

            <div className="tx-form-card">
              <div className="tx-form-section-title">订单图片</div>
              <Form.Upload
                label="图片"
                field="image"
                action={uploadAction}
                accept="image/*"
                headers={{ authorization: getToken() }}
                name="file"
                multiple
                onSuccess={handleSuccess}
                onRemove={handleRemove}
                renderFileOperation={renderFileOperation}
              >
                <Button icon={<IconUpload />}>上传图片</Button>
              </Form.Upload>
              <div className="tx-upload-hint">
                支持多张图片；复制订单时会一并复制已有图片引用，不会重复占用空间。
              </div>
              <ImagePreview
                src={previewSources}
                visible={previewVisible}
                onVisibleChange={setPreviewVisible}
              />
            </div>
          </TabPane>

          <TabPane tab="计算公式" itemKey="formula">
            <Formula />
          </TabPane>
        </Tabs>
      </Form>
    </SideSheet>
  );
};

export default DictOperate;
