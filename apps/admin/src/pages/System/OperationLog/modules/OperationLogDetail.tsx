import React, { useMemo } from "react";
import { Descriptions, SideSheet, Spin, Typography } from "@douyinfe/semi-ui";
import DictTag from "@/components/DictTag";
import { useI18n } from "@/utils/i18n";

const { Text } = Typography;

interface Props {
  visible: boolean;
  loading?: boolean;
  log: Api.System.OperationLog | null;
  onCancel: () => void;
}

/** 请求体是 JSON 时格式化展示，其它情况原样输出。 */
const prettyBody = (raw?: string): string => {
  if (!raw) return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

const OperationLogDetail: React.FC<Props> = ({ visible, loading = false, log, onCancel }) => {
  const { t } = useI18n();
  const body = useMemo(() => prettyBody(log?.requestBody), [log?.requestBody]);

  return (
    <SideSheet title={t("operationLog.detailTitle")} visible={visible} onCancel={onCancel} width={640}>
      <Spin spinning={loading}>
        {log ? (
          <div className="flex flex-col gap-4">
            <Descriptions
              column={1}
              data={[
                { key: t("operationLog.field.time"), value: log.createTime || "-" },
                { key: t("operationLog.field.username"), value: log.username || "-" },
                {
                  key: t("operationLog.field.module"),
                  value: <DictTag dictType="sys_oper_module" value={log.module} />
                },
                {
                  key: t("operationLog.field.action"),
                  value: <DictTag dictType="sys_oper_action" value={log.action} />
                },
                {
                  key: t("operationLog.field.result"),
                  value: <DictTag dictType="sys_oper_result" value={log.status} />
                },
                { key: t("operationLog.field.httpStatus"), value: String(log.httpStatus ?? "-") },
                { key: t("operationLog.field.duration"), value: `${log.durationMs ?? 0} ms` },
                { key: t("operationLog.field.method"), value: log.method || "-" },
                { key: t("operationLog.field.path"), value: <Text copyable>{log.path || "-"}</Text> },
                { key: t("operationLog.field.query"), value: log.query || "-" },
                { key: t("operationLog.field.ip"), value: log.ip || "-" },
                {
                  key: t("operationLog.field.userAgent"),
                  value: <Text size="small">{log.userAgent || "-"}</Text>
                },
                ...(log.errorMsg
                  ? [{ key: t("operationLog.field.error"), value: log.errorMsg }]
                  : [])
              ]}
            />

            <div>
              <Text strong className="block mb-2">
                {t("operationLog.requestBody")}
              </Text>
              {body ? (
                <pre
                  className="m-0 p-3 rounded-2 overflow-auto text-xs leading-normal"
                  style={{
                    maxHeight: 320,
                    background: "var(--semi-color-fill-0)",
                    color: "var(--semi-color-text-1)"
                  }}
                >
                  {body}
                </pre>
              ) : (
                <Text type="tertiary" size="small">
                  {t("operationLog.noBody")}
                </Text>
              )}
            </div>
          </div>
        ) : (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        )}
      </Spin>
    </SideSheet>
  );
};

export default OperationLogDetail;
