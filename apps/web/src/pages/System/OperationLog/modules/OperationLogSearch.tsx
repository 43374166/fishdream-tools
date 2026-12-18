import React, { useMemo, useRef } from "react";
import { Button, Card, Form } from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import { useDict } from "@/hooks/useDict";
import { useI18n } from "@/utils/i18n";
import { localizeDictOptions } from "@/utils/dictI18n";

interface Props {
  model: Api.System.OperationLogSearchParams;
  onSearch: (value: Api.System.OperationLogSearchParams) => void;
  onReset: () => void;
}

/** 只保留日期部分：后端按字符串比较，时间部分由它自己补 */
const formatDate = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/**
 * 操作日志筛选表单。
 *
 * 模块 / 动作 / 结果三个下拉全部来自字典，并按当前语言翻译（locales 的 dict 段）；
 * 字典里没有的新值会回退到后端返回的 dictLabel，不会出现空白项。
 */
const OperationLogSearch: React.FC<Props> = ({ model, onSearch, onReset }) => {
  const { t, locale } = useI18n();
  const formRef = useRef<FormApi>();

  const { data: moduleDict } = useDict("sys_oper_module");
  const { data: actionDict } = useDict("sys_oper_action");
  const { data: resultDict } = useDict("sys_oper_result");

  // 直接从 data 生成 options：useDict 的 options 在「命中缓存」时不会及时刷新，
  // 而 data 一定会随 setData 更新。
  const moduleOptions = useMemo(
    () =>
      moduleDict.map((item) => ({
        label: item.dictLabel || "",
        value: item.dictValue || ""
      })),
    [moduleDict]
  );
  const actionOptions = useMemo(
    () =>
      actionDict.map((item) => ({
        label: item.dictLabel || "",
        value: item.dictValue || ""
      })),
    [actionDict]
  );
  const resultOptions = useMemo(
    () =>
      resultDict.map((item) => ({
        label: item.dictLabel || "",
        value: item.dictValue || ""
      })),
    [resultDict]
  );

  const localizedModuleOptions = useMemo(
    () => localizeDictOptions("sys_oper_module", moduleOptions),
    // locale 参与依赖：切换语言后要重新生成 label
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moduleOptions, locale]
  );
  const localizedActionOptions = useMemo(
    () => localizeDictOptions("sys_oper_action", actionOptions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actionOptions, locale]
  );
  const localizedResultOptions = useMemo(
    () => localizeDictOptions("sys_oper_result", resultOptions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resultOptions, locale]
  );

  const handleReset = () => {
    formRef.current?.reset();
    onReset();
  };

  const handleSearch = async () => {
    try {
      await formRef.current?.validate();
      const values = (formRef.current?.getValues() ?? {}) as Api.System.OperationLogSearchParams & {
        dateRange?: (Date | string)[];
      };
      const { dateRange, ...rest } = values;
      const params: Api.System.OperationLogSearchParams = { ...rest };
      if (Array.isArray(dateRange) && dateRange.length === 2) {
        params.startTime = formatDate(dateRange[0]);
        params.endTime = formatDate(dateRange[1]);
      }
      onSearch(params);
    } catch (error) {
      console.error("Form validation failed:", error);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Form<Api.System.OperationLogSearchParams>
        getFormApi={(api) => (formRef.current = api)}
        initValues={model}
        layout="horizontal"
        labelPosition="left"
      >
        <div className="flex flex-wrap gap-2 items-end">
          <Form.Input
            field="keyword"
            label={t("operationLog.keyword")}
            placeholder={t("operationLog.keywordPlaceholder")}
            style={{ width: 220 }}
            showClear
          />
          <Form.Select
            field="module"
            label={t("operationLog.module")}
            placeholder={t("operationLog.modulePlaceholder")}
            style={{ width: 160 }}
            optionList={localizedModuleOptions}
            showClear
          />
          <Form.Select
            field="action"
            label={t("operationLog.action")}
            placeholder={t("operationLog.actionPlaceholder")}
            style={{ width: 140 }}
            optionList={localizedActionOptions}
            showClear
          />
          <Form.Select
            field="status"
            label={t("operationLog.result")}
            placeholder={t("operationLog.resultPlaceholder")}
            style={{ width: 140 }}
            optionList={localizedResultOptions}
            showClear
          />
          <Form.DatePicker
            field="dateRange"
            label={t("operationLog.time")}
            type="dateRange"
            style={{ width: 260 }}
            placeholder={[t("operationLog.startDate"), t("operationLog.endDate")]}
          />
          <div className="flex gap-2">
            <Button type="primary" onClick={handleSearch}>
              {t("operationLog.search")}
            </Button>
            <Button onClick={handleReset}>{t("operationLog.reset")}</Button>
          </div>
        </div>
      </Form>
    </Card>
  );
};

export default OperationLogSearch;
