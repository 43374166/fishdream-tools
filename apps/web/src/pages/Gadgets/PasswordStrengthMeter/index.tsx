// src/components/PasswordStrengthMeter.tsx
import React, { useState, useEffect } from "react";
import { Input, Progress, Tooltip, Typography } from "@douyinfe/semi-ui";
import { IconAlertCircle, IconTickCircle } from "@douyinfe/semi-icons";
import * as zxcvbn from "@zxcvbn-ts/core";

const { Text } = Typography;

const PasswordStrengthMeter: React.FC = () => {
  const [password, setPassword] = useState("");
  const [strength, setStrength] = useState<{
    score: number;
    feedback: zxcvbn.FeedbackType;
  }>({ score: 0, feedback: { warning: "", suggestions: [] } });

  // 密码强度评估
  useEffect(() => {
    if (password) {
      const result = zxcvbn.zxcvbn(password);
      setStrength({
        score: result.score,
        feedback: result.feedback,
      });
    } else {
      setStrength({ score: 0, feedback: { warning: "", suggestions: [] } });
    }
  }, [password]);

  // 强度条颜色计算
  const getProgressColor = () => {
    switch (strength.score) {
      case 0:
        return "red";
      case 1:
        return "red";
      case 2:
        return "orange";
      case 3:
        return "yellow";
      case 4:
        return "green";
      default:
        return "grey";
    }
  };

  // 强度文本描述
  const getStrengthText = () => {
    const texts = ["密码非常弱", "密码非常弱", "密码比较弱", "密码安全", "密码非常安全"];
    return texts[strength.score] || "";
  };

  return (
    <div className="w-full max-w-md mx-auto p-4">
      <Input
        mode="password"
        value={password}
        onChange={setPassword}
        placeholder="输入密码测试强度"
        className="w-full mb-4"
        showClear
      />

      {/* 强度指示条 */}
      <div className="mb-2">
        <div className="flex justify-between items-center mb-1">
          <Text strong>密码强度: {getStrengthText()}</Text>
          <Text>{strength.score * 25}%</Text>
        </div>
        <Progress
          percent={strength.score * 25}
          stroke={getProgressColor()}
          showInfo={false}
        />
      </div>

      {/* 详细反馈 */}
      {password && (
        <div className="mt-4 space-y-2">
          {strength.feedback.warning && (
            <div className="flex items-start text-red-500">
              <IconAlertCircle className="mr-2 flex-shrink-0" />
              <Text type="danger">{strength.feedback.warning}</Text>
            </div>
          )}

          {strength.feedback.suggestions.length > 0 && (
            <div className="space-y-1">
              <Text strong>改进建议:</Text>
              <ul className="list-disc pl-5 space-y-1">
                {strength.feedback.suggestions.map((suggestion, index) => (
                  <li key={index} className="flex items-start">
                    <IconTickCircle className="mr-2 text-green-500 flex-shrink-0" />
                    <Text>{suggestion}</Text>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 强度等级说明 (Tooltip) */}
      <Tooltip
        content={
          <div className="space-y-1 p-2">
            <div className="flex items-center">
              <div className="w-3 h-3 bg-red-500 mr-2"></div>
              <Text>非常弱 - 容易被破解</Text>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-orange-500 mr-2"></div>
              <Text>弱 - 需要改进</Text>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-yellow-500 mr-2"></div>
              <Text>中等 - 基本安全</Text>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-green-500 mr-2"></div>
              <Text>强 - 安全性良好</Text>
            </div>
          </div>
        }
      >
        <Text link className="inline-block mt-2">
          如何评估密码强度？
        </Text>
      </Tooltip>
    </div>
  );
};

export default PasswordStrengthMeter;
