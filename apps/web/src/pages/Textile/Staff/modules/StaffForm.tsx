import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Form,
  SideSheet,
  Space,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { fetchAddStaff, fetchUpdateStaff } from "@/api/Textile";

const { Text } = Typography;

type Props = {
  visible: boolean;
  employee?: Api.Textile.Staff | null;
  isMobile: boolean;
  onCancel: () => void;
  onSaved: () => void;
};

const POSITIONS = [
  "挡车工",
  "机修工",
  "班组长",
  "质检员",
  "仓管",
  "车间管理",
];

const SHIFTS = ["白班", "夜班", "两班倒", "常白班"];

type FormValues = Api.Textile.Staff;

const STAFF_DEFAULTS: FormValues = {
  name: "",
  employeeNo: "",
  phone: "",
  position: "挡车工",
  shift: "白班",
  workStartTime: "08:00",
  workEndTime: "20:00",
  shiftDays: 7,
  status: 1,
  remark: "",
};

/** 把 TimePicker 可能返回的 Date / HH:mm:ss 统一成 HH:mm */
function normalizeClock(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 5);
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

export default function StaffForm({
  visible,
  employee,
  isMobile,
  onCancel,
  onSaved,
}: Props) {
  const [formApi, setFormApi] = useState<FormApi<FormValues> | null>(null);
  const [loading, setLoading] = useState(false);

  const initialValues = useMemo<FormValues>(
    () => ({ ...STAFF_DEFAULTS }),
    []
  );

  useEffect(() => {
    if (!visible || !formApi) return;
    const values = employee
      ? {
          ...STAFF_DEFAULTS,
          ...employee,
          status: employee.status ?? 1,
          shiftDays: employee.shiftDays ?? 0,
        }
      : { ...STAFF_DEFAULTS };
    formApi.setValues(values, { isOverride: true });
    setLoading(false);
  }, [visible, employee, formApi]);

  const handleSubmit = async () => {
    try {
      await formApi?.validate();
      const values = formApi?.getValues();
      if (!values) return;
      setLoading(true);

      const payload: Api.Textile.Staff = {
        ...values,
        id: employee?.id,
        status: Number(values.status) === 0 ? 0 : 1,
        name: values.name?.trim(),
        employeeNo: values.employeeNo?.trim(),
        phone: values.phone?.trim(),
        workStartTime: normalizeClock(values.workStartTime),
        workEndTime: normalizeClock(values.workEndTime),
        shiftDays: Math.max(0, Math.min(365, Number(values.shiftDays) || 0)),
      };

      const result = employee?.id
        ? await fetchUpdateStaff(payload)
        : await fetchAddStaff(payload);

      if (result.error) {
        Toast.error(result.error.message || "保存失败");
        return;
      }

      Toast.success(employee?.id ? "员工信息已更新" : "员工已添加");
      onSaved();
      onCancel();
    } catch (error: any) {
      if (error?.length) Toast.warning("请先完善必填项");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideSheet
      visible={visible}
      onCancel={onCancel}
      title={<Text strong>{employee?.id ? "编辑员工" : "新增员工"}</Text>}
      width={isMobile ? "100%" : 560}
      placement="right"
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Text type="tertiary" size="small">
            姓名、岗位为必填项
          </Text>
          <Space>
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" loading={loading} onClick={handleSubmit}>
              保存
            </Button>
          </Space>
        </div>
      }
    >
      <Form<FormValues>
        initValues={initialValues}
        getFormApi={(api) => setFormApi(api)}
        labelPosition="top"
        labelAlign="left"
      >
        <Card
          title="基本信息"
          style={{ marginBottom: 16 }}
          bodyStyle={{ padding: 16 }}
        >
          <Form.Input
            label="姓名"
            field="name"
            placeholder="请输入员工姓名"
            rules={[{ required: true, message: "请输入员工姓名" }]}
          />
          <Form.Input
            label="工号"
            field="employeeNo"
            placeholder="如 A-018（同一账号下不可重复）"
          />
          <Form.Input
            label="手机号"
            field="phone"
            placeholder="请输入手机号"
            inputMode="tel"
            rules={[
              {
                pattern: /^1\d{10}$/,
                message: "请输入 11 位手机号",
              },
            ]}
          />
        </Card>

        <Card
          title="岗位与班次"
          style={{ marginBottom: 16 }}
          bodyStyle={{ padding: 16 }}
        >
          <Form.Select
            label="岗位"
            field="position"
            placeholder="请选择岗位"
            optionList={POSITIONS.map((item) => ({ value: item, label: item }))}
            style={{ width: "100%" }}
            rules={[{ required: true, message: "请选择岗位" }]}
          />
          <Form.Select
            label="班次"
            field="shift"
            placeholder="请选择班次"
            optionList={SHIFTS.map((item) => ({ value: item, label: item }))}
            style={{ width: "100%" }}
          />
          <Form.Select
            label="状态"
            field="status"
            placeholder="请选择在职状态"
            optionList={[
              { value: 1, label: "在职" },
              { value: 0, label: "停用" },
            ]}
            style={{ width: "100%" }}
          />
        </Card>

        <Card
          title="上下班与换班"
          style={{ marginBottom: 16 }}
          bodyStyle={{ padding: 16 }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
              gap: 12,
            }}
          >
            <Form.TimePicker
              label="上班时间"
              field="workStartTime"
              type="time"
              format="HH:mm"
              placeholder="请选择上班时间"
              style={{ width: "100%" }}
            />
            <Form.TimePicker
              label="下班时间"
              field="workEndTime"
              type="time"
              format="HH:mm"
              placeholder="请选择下班时间"
              style={{ width: "100%" }}
            />
          </div>
          <Form.InputNumber
            label="多少天后换班"
            field="shiftDays"
            min={1}
            max={365}
            precision={0}
            suffix="天"
            placeholder="如 7"
            style={{ width: isMobile ? "100%" : 220 }}
          />
        </Card>

        <Card title="备注" bodyStyle={{ padding: 16 }}>
          <Form.TextArea
            rows={3}
            label="备注"
            field="remark"
            placeholder="技能、负责区域等补充信息"
          />
        </Card>
      </Form>
    </SideSheet>
  );
}
