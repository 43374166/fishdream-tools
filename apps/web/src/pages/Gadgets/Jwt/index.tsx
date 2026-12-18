// src/components/JwtParser.tsx
import React, { useState } from "react";
import {
  Button,
  Input,
  TextArea,
  Space,
  Toast,
  Typography,
  Collapse,
  JsonViewer,
} from "@douyinfe/semi-ui";
import { IconKey, IconCopy } from "@douyinfe/semi-icons";
import { JwtHelper } from "@/utils";
import { JWTPayload } from "jose";

const { Text, Title } = Typography;
const { Panel } = Collapse;

const JwtParser: React.FC = () => {
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [payload, setPayload] = useState<JWTPayload | null>(null);
  const [header, setHeader] = useState<Record<string, unknown> | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [isExpired, setIsExpired] = useState(false);

  // 解析JWT（不验证签名）
  const handleDecode = () => {
    try {
      const decoded = JwtHelper.decode(token);
      const [headerPart] = token.split(".");
      const header = JSON.parse(atob(headerPart));

      setPayload(decoded);
      setHeader(header);
      setIsVerified(false);
      setIsExpired(JwtHelper.isExpired(decoded));
      Toast.success("JWT解析成功");
    } catch (error) {
      Toast.error(error instanceof Error ? error.message : "解析失败");
    }
  };

  // 验证JWT签名
  const handleVerify = async () => {
    try {
      const verifiedPayload = await JwtHelper.verify(
        token,
        secret || undefined
      );
      setPayload(verifiedPayload);
      setIsVerified(true);
      setIsExpired(JwtHelper.isExpired(verifiedPayload));
      Toast.success("JWT验证通过");
    } catch (error) {
      Toast.error(error instanceof Error ? error.message : "验证失败");
    }
  };

  // 复制到剪贴板
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    Toast.info("已复制");
  };

  return (
    <div className="w-full max-w-3xl mx-auto p-4">
      <Title heading={2} className="flex items-center mb-6">
        <IconKey className="mr-2" />
        JWT解析工具
      </Title>

      <Space vertical className="w-full" spacing={16}>
        <TextArea
          value={token}
          onChange={setToken}
          placeholder="输入JWT Token"
          rows={4}
          className="w-full font-mono text-sm"
          showClear
        />

        <Input
          value={secret}
          onChange={setSecret}
          placeholder="输入密钥（可选，用于验证签名）"
          className="w-full"
          showClear
        />

        <div className="flex space-x-3">
          <Button
            theme="solid"
            type="primary"
            onClick={handleDecode}
            disabled={!token}
          >
            解析JWT
          </Button>
          <Button
            theme="solid"
            type="secondary"
            onClick={handleVerify}
            disabled={!token}
          >
            验证签名
          </Button>
        </div>
      </Space>

      {/* 解析结果展示 */}
      {(payload || header) && (
        <div className="mt-8 space-y-6">
          <div className="flex items-center justify-between">
            <Title heading={4}>解析结果</Title>
            <div className="flex space-x-2">
              {isVerified && (
                <span className="px-2 py-1 bg-green-100 text-green-800 text-sm rounded">
                  已验证
                </span>
              )}
              {isExpired && (
                <span className="px-2 py-1 bg-red-100 text-red-800 text-sm rounded">
                  已过期
                </span>
              )}
            </div>
          </div>

          <Collapse defaultActiveKey={["header", "payload"]}>
            <Panel header="Header" itemKey="header">
              <div className="relative">
                <Button
                  icon={<IconCopy />}
                  size="small"
                  className="absolute right-2 top-2"
                  onClick={() =>
                    copyToClipboard(JSON.stringify(header, null, 2))
                  }
                />
                <JsonViewer value={JSON.stringify(header, null, 2)} width={'100%'} />
              </div>
            </Panel>

            <Panel header="Payload" itemKey="payload">
              <div className="relative">
                <Button
                  icon={<IconCopy />}
                  size="small"
                  className="absolute right-2 top-2"
                  onClick={() =>
                    copyToClipboard(JSON.stringify(payload, null, 2))
                  }
                />
                <JsonViewer value={JSON.stringify(payload, null, 2)} width={'100%'}>
                </JsonViewer>
              </div>
            </Panel>
          </Collapse>

          {/* 标准字段解释 */}
          <Collapse>
            <Panel header="标准字段说明" itemKey="standard-fields">
              <div className="space-y-3 text-sm">
                {payload?.iss && (
                  <div>
                    <Text strong>iss (Issuer):</Text> {payload.iss} - 签发者
                  </div>
                )}
                {payload?.sub && (
                  <div>
                    <Text strong>sub (Subject):</Text> {payload.sub} - 主题
                  </div>
                )}
                {payload?.aud && (
                  <div>
                    <Text strong>aud (Audience):</Text>{" "}
                    {typeof payload.aud === "string"
                      ? payload.aud
                      : payload.aud.join(", ")}{" "}
                    - 受众
                  </div>
                )}
                {payload?.exp && (
                  <div>
                    <Text strong>exp (Expiration):</Text>{" "}
                    {new Date(payload.exp * 1000).toLocaleString()} - 过期时间
                  </div>
                )}
                {payload?.nbf && (
                  <div>
                    <Text strong>nbf (Not Before):</Text>{" "}
                    {new Date(payload.nbf * 1000).toLocaleString()} - 生效时间
                  </div>
                )}
                {payload?.iat && (
                  <div>
                    <Text strong>iat (Issued At):</Text>{" "}
                    {new Date(payload.iat * 1000).toLocaleString()} - 签发时间
                  </div>
                )}
                {payload?.jti && (
                  <div>
                    <Text strong>jti (JWT ID):</Text> {payload.jti} -
                    JWT唯一标识
                  </div>
                )}
              </div>
            </Panel>
          </Collapse>
        </div>
      )}
    </div>
  );
};

export default JwtParser;
