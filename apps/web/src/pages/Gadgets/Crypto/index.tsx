// src/components/CryptoDemo.tsx
import React, { useState } from 'react';
import { Button, TextArea, Space, Toast, Typography, TabPane, Tabs } from '@douyinfe/semi-ui';
import { IconLock, IconUnlock, IconCopy } from '@douyinfe/semi-icons';
import { CryptoHelper } from '@/utils';

const { Text } = Typography;

const Crypto: React.FC = () => {
  const [activeTab, setActiveTab] = useState('aes');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [secretKey, setSecretKey] = useState('your-secret-key-123');

  // AES加密处理
  const handleAESEncrypt = () => {
    try {
      const encrypted = CryptoHelper.encrypt(inputText, secretKey);
      setOutputText(encrypted);
      Toast.success('加密成功');
    } catch (error) {
      Toast.error(error instanceof Error ? error.message : String(error));
    }
  };

  // AES解密处理
  const handleAESDecrypt = () => {
    try {
      const decrypted = CryptoHelper.decrypt(inputText, secretKey);
      setOutputText(decrypted);
      Toast.success('解密成功');
    } catch (error) {
      Toast.error(error instanceof Error ? error.message : String(error));
    }
  };

  // Base64编码
  const handleBase64Encode = () => {
    try {
      setOutputText(CryptoHelper.base64Encode(inputText));
      Toast.success('编码成功');
    } catch (error) {
      Toast.error('编码失败');
    }
  };

  // Base64解码
  const handleBase64Decode = () => {
    try {
      setOutputText(CryptoHelper.base64Decode(inputText));
      Toast.success('解码成功');
    } catch (error) {
      Toast.error('解码失败 - 输入必须是有效的Base64');
    }
  };

  // 复制到剪贴板
  const copyToClipboard = () => {
    navigator.clipboard.writeText(outputText);
    Toast.info('已复制到剪贴板');
  };

  // 生成新密钥
  const generateNewKey = () => {
    const newKey = CryptoJS.lib.WordArray.random(32).toString();
    setSecretKey(newKey);
    Toast.success('新密钥已生成');
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-4">
      <Tabs
        activeKey={activeTab}
        onChange={key => {
          setActiveTab(key);
          setOutputText('');
        }}
        className="mb-6"
      >
        <TabPane tab="AES加解密" itemKey="aes">
          <Space vertical className="w-full" spacing={16}>
            <TextArea
              value={secretKey}
              onChange={setSecretKey}
              placeholder="输入加密密钥"
              className="w-full"
              showClear
            />

            <div className="flex space-x-2">
              <Button onClick={generateNewKey}>生成新密钥</Button>
              <Button
                icon={<IconCopy />}
                onClick={() => {
                  navigator.clipboard.writeText(secretKey);
                  Toast.info('密钥已复制');
                }}
              />
            </div>

            <TextArea
              value={inputText}
              onChange={setInputText}
              placeholder={activeTab === 'aes' ? '输入要加密/解密的文本' : '输入Base64文本'}
              rows={4}
              className="w-full"
              showClear
            />

            <div className="flex space-x-3">
              <Button
                theme="solid"
                type="primary"
                onClick={handleAESEncrypt}
                icon={<IconLock />}
              >
                加密
              </Button>
              <Button
                theme="solid"
                type="tertiary"
                onClick={handleAESDecrypt}
                icon={<IconUnlock />}
              >
                解密
              </Button>
            </div>
          </Space>
        </TabPane>

        <TabPane tab="Base64编解码" itemKey="base64">
          <Space vertical className="w-full" spacing={16}>
            <TextArea
              value={inputText}
              onChange={setInputText}
              placeholder="输入要编码/解码的文本"
              rows={4}
              className="w-full"
              showClear
            />

            <div className="flex space-x-3">
              <Button
                theme="solid"
                type="primary"
                onClick={handleBase64Encode}
              >
                Base64编码
              </Button>
              <Button
                theme="solid"
                type="tertiary"
                onClick={handleBase64Decode}
              >
                Base64解码
              </Button>
            </div>
          </Space>
        </TabPane>
      </Tabs>

      {/* 结果输出区域 */}
      {outputText && (
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <Text strong>{activeTab === 'aes' ? '加密/解密结果' : 'Base64结果'}</Text>
            <Button
              icon={<IconCopy />}
              onClick={copyToClipboard}
              size="small"
            />
          </div>
          <TextArea
            value={outputText}
            readOnly
            rows={6}
            className="w-full font-mono text-sm"
          />

          {activeTab === 'aes' && (
            <Text type="tertiary" className="mt-2 block">
              提示：请妥善保存密钥，解密时需要相同的密钥
            </Text>
          )}
        </div>
      )}
    </div>
  );
};

export default Crypto;
