import React, { useState } from 'react';
import { Button, Input, TextArea, Toast, Typography } from '@douyinfe/semi-ui';
import {
  IconComment,
  IconMail,
  IconSend,
  IconTickCircle,
} from '@douyinfe/semi-icons';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { submitFeedback } from '@/api/Feedback';
import type { RootState } from '@/store/store';
import './feedback.scss';

const { Title } = Typography;
const APP_TITLE = import.meta.env.VITE_APP_TITLE || '鱼梦工具';

const FEEDBACK_TYPES = [
  { value: '功能建议', desc: '希望增加或调整的功能' },
  { value: '问题反馈', desc: '遇到异常、报错或数据问题' },
  { value: '界面体验', desc: '布局、交互与可读性建议' },
  { value: '性能问题', desc: '加载慢、卡顿或响应不及时' },
  { value: '其他', desc: '其他想告诉我们的内容' },
] as const;

function requestMessage(error: unknown) {
  if (!error) return '提交失败，请稍后重试';
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '提交失败，请稍后重试';
}

const FeedbackPage: React.FC = () => {
  const navigate = useNavigate();
  const profile = useSelector((state: RootState) => state.user.profile);
  const [type, setType] = useState<string>(FEEDBACK_TYPES[0].value);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const accountLabel =
    profile?.userInfo?.nickname || profile?.username || '当前账号';

  const handleSubmit = async () => {
    const text = message.trim();
    if (text.length < 2) {
      setError('请至少输入 2 个字的反馈内容');
      return;
    }
    if (text.length > 1000) {
      setError('反馈内容最多 1000 字');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await submitFeedback({
        type,
        message: text,
        contact: contact.trim() || undefined,
        pageUrl: window.location.href,
      });
      if (response.error || !response.data) {
        throw response.error || new Error('提交失败，请稍后重试');
      }
      setSubmitted(true);
      setMessage('');
      setContact('');
      Toast.success('反馈已提交，感谢你的建议');
    } catch (err) {
      setError(requestMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="feedback-page">
      <header className="feedback-hero">
        <span className="feedback-eyebrow">FEEDBACK / 反馈意见</span>
        <h1>说说你的想法</h1>
        <p>
          你的建议会直接送到后台，帮助我们持续改进 {APP_TITLE}。
          每一条反馈我们都会认真查看。
        </p>
      </header>

      <div className="feedback-layout">
        <section className="feedback-card">
          {submitted ? (
            <div className="feedback-success" role="status">
              <span className="feedback-success__icon" aria-hidden="true">
                <IconTickCircle />
              </span>
              <Title heading={3}>反馈已提交</Title>
              <p>
                感谢你帮助 {APP_TITLE} 变得更好。我们会在后台统一整理和查看你的反馈。
              </p>
              <div className="feedback-success__actions">
                <Button
                  theme="solid"
                  type="primary"
                  size="large"
                  onClick={() => setSubmitted(false)}
                >
                  继续反馈
                </Button>
                <Button size="large" onClick={() => navigate(-1)}>
                  返回上一页
                </Button>
              </div>
            </div>
          ) : (
            <div className="feedback-form">
              <div className="feedback-field">
                <div className="feedback-label-row">
                  <label>反馈类型</label>
                  <span>选择最接近的一项</span>
                </div>
                <div className="feedback-type-grid" role="group" aria-label="反馈类型">
                  {FEEDBACK_TYPES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={type === item.value ? 'is-active' : ''}
                      aria-pressed={type === item.value}
                      onClick={() => setType(item.value)}
                    >
                      <IconComment />
                      <strong>{item.value}</strong>
                      <small>{item.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="feedback-field">
                <div className="feedback-label-row">
                  <label htmlFor="feedback-message">反馈内容</label>
                  <span>{message.length} / 1000</span>
                </div>
                <TextArea
                  id="feedback-message"
                  value={message}
                  onChange={(value) => setMessage(String(value || '').slice(0, 1000))}
                  placeholder="请尽量描述清楚你遇到的问题或希望新增的功能，例如：希望在拍摄策划里可以按站、蹲、坐、躺、趴、走、跑、跳快速选择动作。"
                  autosize={{ minRows: 7, maxRows: 14 }}
                />
              </div>

              <div className="feedback-field">
                <div className="feedback-label-row">
                  <label htmlFor="feedback-contact">联系方式</label>
                  <span>选填</span>
                </div>
                <Input
                  id="feedback-contact"
                  size="large"
                  prefix={<IconMail />}
                  value={contact}
                  onChange={setContact}
                  placeholder="邮箱、QQ 或手机号，方便需要时联系你"
                  maxLength={128}
                />
                <p className="feedback-help">
                  不填写也可以提交，反馈仍会完整进入后台。
                </p>
              </div>

              {error ? (
                <div className="feedback-error" role="alert">
                  {error}
                </div>
              ) : null}

              <Button
                className="feedback-submit"
                theme="solid"
                type="primary"
                size="large"
                block
                icon={<IconSend />}
                loading={loading}
                onClick={() => void handleSubmit()}
              >
                提交反馈
              </Button>
            </div>
          )}
        </section>

        <aside className="feedback-side">
          <div className="feedback-side-card">
            <span className="feedback-eyebrow">WE READ EVERY NOTE</span>
            <h2>每条反馈都会进入后台</h2>
            <p>
              提交后会自动记录当前账号、反馈类型、内容和提交时间，管理员可以在后台的“反馈意见”中查看并处理。
            </p>
            <ul>
              <li>功能建议与使用痛点</li>
              <li>界面布局与操作体验</li>
              <li>异常报错与性能问题</li>
              <li>其他想告诉我们的意见</li>
            </ul>
          </div>
          <div className="feedback-account-card">
            <span>当前提交账号</span>
            <strong>{accountLabel}</strong>
            <small>系统会自动关联账号，无需重复填写身份信息</small>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default FeedbackPage;
