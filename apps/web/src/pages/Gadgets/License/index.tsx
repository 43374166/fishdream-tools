import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banner,
  Button,
  Card,
  Checkbox,
  Divider,
  Input,
  InputNumber,
  Popconfirm,
  Space,
  Table,
  Tag,
  TextArea,
  Toast,
  Typography,
} from "@douyinfe/semi-ui";
import {
  IconAlertTriangle,
  IconCopy,
  IconDelete,
  IconKey,
  IconRefresh,
  IconSearch,
  IconShield,
  IconTick,
} from "@douyinfe/semi-icons";
import { useTable } from "@/hooks/tables/useTable";
import {
  fetchDeleteLicense,
  fetchGetLicenseList,
  fetchGetLicensePublicKey,
  fetchIssueLicense,
  fetchVerifyLicense,
} from "@/api/License";

const { Title, Text, Paragraph } = Typography;

/** 机器码：16 位小写十六进制 */
const MACHINE_PATTERN = /^[0-9a-f]{16}$/;

const formatDate = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
};

const today = () => formatDate(new Date());

/** 宽容机器码输入：用户可能粘成 EEDF-1025-70CE-A6E1 */
const normalizeMachine = (raw: string) => raw.replace(/[\s\-_:.]/g, "").toLowerCase();

const copyText = async (text: string, tip = "已复制到剪贴板") => {
  try {
    await navigator.clipboard.writeText(text);
    Toast.success(tip);
  } catch {
    Toast.error("复制失败，请手动选中复制");
  }
};

/**
 * 激活码签发（小工具）
 * 私钥只存在于服务端：本页只负责收集表单、调用接口、展示与复制，
 * 任何情况下都不会把私钥带到浏览器。
 */
const LicenseIssue: React.FC = () => {
  // ===== 表单状态 =====
  const [buyer, setBuyer] = useState("");
  const [name, setName] = useState("");
  const [machine, setMachine] = useState("");
  const [machineTouched, setMachineTouched] = useState(false);
  const [issued, setIssued] = useState(today());
  const [days, setDays] = useState<number>(365);
  const [perpetual, setPerpetual] = useState(false);
  const [remark, setRemark] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Api.License.LicenseIssueResult | null>(null);
  const [keyInfo, setKeyInfo] = useState<Api.License.LicensePublicKeyInfo | null>(null);

  // ===== 验签状态 =====
  const [verifyInput, setVerifyInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<Api.License.LicenseVerifyResult | null>(null);

  // ===== 记录表搜索条件 =====
  const [searchBuyer, setSearchBuyer] = useState("");
  const [searchMachine, setSearchMachine] = useState("");

  // 用于在表格列里触发刷新（表格列函数在 hook 初始化时只取一次）
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  const machineValid = machine === "" || MACHINE_PATTERN.test(machine);

  const expiresPreview = useMemo(() => {
    if (perpetual || !issued || !days || days <= 0) return "";
    const base = new Date(issued + "T00:00:00");
    if (Number.isNaN(base.getTime())) return "";
    base.setDate(base.getDate() + days);
    return formatDate(base);
  }, [issued, days, perpetual]);

  const {
    loading,
    columns,
    data,
    getData,
    pagination,
    searchParams,
    updateSearchParams,
    resetSearchParams,
  } = useTable<typeof fetchGetLicenseList>({
    apiFn: fetchGetLicenseList,
    apiParams: {
      pageNum: 1,
      pageSize: 10,
      orderByColumn: "id",
      isAsc: "desc",
      buyer: null,
      machine: null,
      keyword: null,
    },
    columns: () => [
      { title: "ID", dataIndex: "id", key: "id", width: 70, align: "center" },
      { title: "买家编号", dataIndex: "buyer", key: "buyer", width: 120 },
      {
        title: "名称",
        dataIndex: "name",
        key: "name",
        width: 110,
        render: (value: string) => value || "-",
      },
      {
        title: "机器码",
        dataIndex: "machine",
        key: "machine",
        width: 180,
        render: (value: string) =>
          value ? (
            <Text className="font-mono" size="small">
              {value}
            </Text>
          ) : (
            <Tag color="grey" size="small">
              未绑定
            </Tag>
          ),
      },
      { title: "签发", dataIndex: "issued", key: "issued", width: 110 },
      {
        title: "到期",
        dataIndex: "expires",
        key: "expires",
        width: 110,
        render: (value: string) =>
          value ? (
            value
          ) : (
            <Tag color="green" size="small">
              永久
            </Tag>
          ),
      },
      {
        title: "激活码",
        dataIndex: "licenseCode",
        key: "licenseCode",
        render: (value: string) => (
          <Space spacing={6}>
            <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 220 }} size="small">
              {value}
            </Text>
            <Button
              size="small"
              theme="borderless"
              icon={<IconCopy />}
              onClick={() => copyText(value, "激活码已复制")}
            />
          </Space>
        ),
      },
      { title: "创建时间", dataIndex: "createTime", key: "createTime", width: 170 },
      {
        title: "操作",
        key: "operate",
        width: 90,
        render: (_: unknown, record: Api.License.LicenseRecord) => (
          <Popconfirm
            title="确认删除这条签发记录？"
            content="仅清理台账，不影响已经发出去的激活码"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button size="small" type="danger" theme="borderless" icon={<IconDelete />}>
              删除
            </Button>
          </Popconfirm>
        ),
      },
    ],
    immediate: false,
  });

  useEffect(() => {
    refreshRef.current = async () => {
      await getData();
    };
  }, [getData]);

  const handleDelete = useCallback(async (id: CommonType.IdType) => {
    const { error } = await fetchDeleteLicense(id);
    if (error) return;
    Toast.success("已删除签发记录");
    await refreshRef.current();
  }, []);

  const loadKeyInfo = useCallback(async () => {
    const { data: info, error } = await fetchGetLicensePublicKey();
    if (error || !info) return;
    setKeyInfo(info);
  }, []);

  useEffect(() => {
    loadKeyInfo();
  }, [loadKeyInfo]);

  const handleIssue = async () => {
    if (!buyer.trim()) {
      Toast.warning("请输入买家编号");
      return;
    }
    if (machine && !MACHINE_PATTERN.test(machine)) {
      setMachineTouched(true);
      Toast.warning("机器码必须是 16 位十六进制，留空表示不绑定机器");
      return;
    }

    setSubmitting(true);
    try {
      const { data: issuedResult, error } = await fetchIssueLicense({
        buyer: buyer.trim(),
        name: name.trim() || undefined,
        machine: machine || undefined,
        issued: issued || undefined,
        days: perpetual ? 0 : days,
        remark: remark.trim() || undefined,
      });
      if (error || !issuedResult) return;

      setResult(issuedResult);
      Toast.success("激活码已生成，并已写入数据库");
      await getData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setBuyer("");
    setName("");
    setMachine("");
    setMachineTouched(false);
    setIssued(today());
    setDays(365);
    setPerpetual(false);
    setRemark("");
    setResult(null);
  };

  const handleVerify = async () => {
    if (!verifyInput.trim()) {
      Toast.warning("请粘贴要验签的激活码");
      return;
    }
    setVerifying(true);
    try {
      const { data: verified, error } = await fetchVerifyLicense(verifyInput.trim());
      if (error) return;
      setVerifyResult(verified);
    } finally {
      setVerifying(false);
    }
  };

  const handleSearch = () => {
    updateSearchParams({
      ...searchParams,
      pageNum: 1,
      buyer: searchBuyer || null,
      machine: searchMachine || null,
    });
  };

  const handleResetSearch = () => {
    setSearchBuyer("");
    setSearchMachine("");
    resetSearchParams();
  };

  const keyReady = !!keyInfo?.available;
  const keyMatched = !!keyInfo?.matchesVerifier;

  return (
    <div className="w-full max-w-5xl mx-auto p-4">
      <Title heading={2} className="flex items-center mb-2">
        <IconShield className="mr-2" />
        激活码签发
      </Title>
      <Paragraph type="tertiary" className="mb-4">
        网页只收集表单，签名在服务端完成；私钥不会出现在浏览器里。激活码格式为
        base64url(payload).base64url(ECDSA P-256 裸 r||s 签名)。
      </Paragraph>

      {/* 私钥/公钥状态 */}
      {keyInfo && !keyReady && (
        <Banner
          type="danger"
          className="mb-4"
          icon={<IconAlertTriangle />}
          description={
            "服务端签发私钥未就绪：" +
            (keyInfo.error || "") +
            "。请把真实私钥 PEM 放到 " +
            keyInfo.privateKeyPath +
            " 或设置环境变量 LICENSE_PRIVATE_KEY 后重启服务。"
          }
        />
      )}
      {keyReady && !keyMatched && (
        <Banner
          type="warning"
          className="mb-4"
          icon={<IconAlertTriangle />}
          description={
            "当前服务端公钥与验证方内置公钥不一致，签出的激活码无法在客户端激活。" +
            "请把真实私钥覆盖到 " +
            keyInfo?.privateKeyPath +
            " 后重启服务。"
          }
        />
      )}
      {keyReady && keyMatched && (
        <Banner
          type="success"
          className="mb-4"
          icon={<IconTick />}
          description="服务端签发私钥与验证方内置公钥一致，签出的激活码可在客户端激活。"
        />
      )}

      {/* 签发 */}
      <Card
        title="签发新的激活码"
        headerExtraContent={
          <Button size="small" icon={<IconRefresh />} onClick={loadKeyInfo}>
            刷新密钥状态
          </Button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Text strong>买家编号 *</Text>
            <Input
              className="mt-1"
              value={buyer}
              onChange={setBuyer}
              placeholder="例如 A-0007"
              showClear
            />
          </div>
          <div>
            <Text strong>买家名称</Text>
            <Input
              className="mt-1"
              value={name}
              onChange={setName}
              placeholder="例如 张老板"
              showClear
            />
          </div>
          <div className="md:col-span-2">
            <Text strong>机器码（可选，填了就绑定这台机器）</Text>
            <Input
              className="mt-1"
              value={machine}
              onChange={(value) => {
                setMachine(normalizeMachine(value));
                setMachineTouched(true);
              }}
              onBlur={() => setMachineTouched(true)}
              placeholder="粘贴 EEDF-1025-70CE-A6E1 会自动去横线并转小写；留空表示不绑定机器"
              prefix={<IconKey />}
              suffix={
                machine ? (
                  machineValid ? (
                    <IconTick style={{ color: "var(--semi-color-success)" }} />
                  ) : (
                    <IconAlertTriangle style={{ color: "var(--semi-color-danger)" }} />
                  )
                ) : null
              }
            />
            {machineTouched && machine && !machineValid && (
              <Text type="danger" size="small">
                机器码必须是 16 位十六进制（当前 {machine.length} 位）
              </Text>
            )}
            {machineTouched && machineValid && machine && (
              <Text type="success" size="small">
                机器码有效：{machine}
              </Text>
            )}
          </div>
          <div>
            <Text strong>签发日期</Text>
            <Input
              className="mt-1"
              value={issued}
              onChange={setIssued}
              placeholder="YYYY-MM-DD"
            />
          </div>
          <div>
            <Text strong>有效期</Text>
            <Space className="mt-1" align="center">
              <InputNumber
                value={days}
                min={1}
                max={36500}
                disabled={perpetual}
                onChange={(value) => setDays(Number(value) || 0)}
                suffix="天"
                style={{ width: 150 }}
              />
              <Checkbox
                checked={perpetual}
                onChange={(e) => setPerpetual(!!e.target?.checked)}
              >
                永久有效
              </Checkbox>
            </Space>
            <div>
              <Text type="tertiary" size="small">
                到期日期：{perpetual ? "永久" : expiresPreview || "—"}
              </Text>
            </div>
          </div>
          <div className="md:col-span-2">
            <Text strong>备注</Text>
            <Input
              className="mt-1"
              value={remark}
              onChange={setRemark}
              placeholder="渠道 / 订单号等，仅内部留痕"
              showClear
            />
          </div>
        </div>

        <Divider margin="16px 0" />

        <Space>
          <Button
            theme="solid"
            type="primary"
            icon={<IconShield />}
            loading={submitting}
            onClick={handleIssue}
          >
            生成激活码
          </Button>
          <Button onClick={handleReset}>重置</Button>
        </Space>
      </Card>

      {/* 签发结果 */}
      {result && (
        <Card className="mt-4" title="签发结果（已写入数据库）">
          <TextArea
            value={result.licenseCode}
            readOnly
            autosize={{ minRows: 3, maxRows: 6 }}
            className="font-mono text-sm"
          />
          <Space className="mt-3">
            <Button
              theme="solid"
              type="primary"
              icon={<IconCopy />}
              onClick={() => copyText(result.licenseCode, "激活码已复制")}
            >
              一键复制激活码
            </Button>
            <Button
              icon={<IconCopy />}
              onClick={() => copyText(result.payload, "payload 已复制")}
            >
              复制 payload
            </Button>
          </Space>
          <div className="mt-3">
            <Text type="tertiary" size="small">
              被签名的原始 JSON：{result.payload}
            </Text>
          </div>
          <div>
            <Text type="tertiary" size="small">
              买家 {result.record.buyer}
              {result.record.name ? "（" + result.record.name + "）" : ""} · 机器码{" "}
              {result.record.machine || "未绑定"} · 到期{" "}
              {result.record.expires || "永久"}
            </Text>
          </div>
        </Card>
      )}

      {/* 记录表 */}
      <Card className="mt-4" title="签发记录">
        <Space className="mb-3" wrap>
          <Input
            value={searchBuyer}
            onChange={setSearchBuyer}
            placeholder="买家编号"
            showClear
            style={{ width: 180 }}
          />
          <Input
            value={searchMachine}
            onChange={(value) => setSearchMachine(normalizeMachine(value))}
            placeholder="机器码"
            showClear
            style={{ width: 220 }}
          />
          <Button icon={<IconSearch />} onClick={handleSearch}>
            查询
          </Button>
          <Button onClick={handleResetSearch}>重置</Button>
          <Button icon={<IconRefresh />} onClick={() => getData()}>
            刷新
          </Button>
        </Space>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={pagination}
          size="small"
        />
      </Card>

      {/* 验签 */}
      <Card className="mt-4" title="验签自检（服务端）">
        <TextArea
          value={verifyInput}
          onChange={setVerifyInput}
          placeholder="粘贴一条激活码，验证签名是否由当前服务端私钥签发"
          autosize={{ minRows: 2, maxRows: 5 }}
          className="font-mono text-sm"
        />
        <Space className="mt-3">
          <Button theme="solid" type="tertiary" loading={verifying} onClick={handleVerify}>
            验签
          </Button>
          <Button
            onClick={() => {
              setVerifyInput("");
              setVerifyResult(null);
            }}
          >
            清空
          </Button>
        </Space>
        {verifyResult && (
          <div className="mt-3">
            {verifyResult.valid ? (
              <>
                <Tag color="green" size="large">
                  验签通过
                </Tag>
                <Paragraph className="mt-2">
                  {JSON.stringify(verifyResult.payload, null, 2)}
                </Paragraph>
              </>
            ) : (
              <>
                <Tag color="red" size="large">
                  验签未通过
                </Tag>
                <Paragraph type="danger" className="mt-2">
                  {verifyResult.reason}
                </Paragraph>
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};

export default LicenseIssue;
