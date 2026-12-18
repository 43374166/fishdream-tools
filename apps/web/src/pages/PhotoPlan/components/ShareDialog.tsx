import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { sharePhotoPlanApi, apiErrorText } from '../api';
import { downloadBlob } from '../imageTools';
import type { ShareResult } from '../types';

interface Props {
  visible: boolean;
  projectId: string;
  projectTitle: string;
  initialAllowOriginal?: boolean;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { value: 0, label: '永久有效' },
  { value: 24 * 3600, label: '1 天' },
  { value: 7 * 24 * 3600, label: '7 天' },
  { value: 30 * 24 * 3600, label: '30 天' },
];

function absoluteShareURL(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}${normalized}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

const ShareDialog: React.FC<Props> = ({
  visible,
  projectId,
  projectTitle,
  initialAllowOriginal,
  onClose,
}) => {
  const [expiresInSeconds, setExpiresInSeconds] = useState(7 * 24 * 3600);
  const [allowReadOriginal, setAllowReadOriginal] = useState(
    Boolean(initialAllowOriginal)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShareResult | null>(null);
  const [qrImages, setQrImages] = useState<{ read: string; collab: string }>({
    read: '',
    collab: '',
  });
  const [copied, setCopied] = useState<'read' | 'collab' | ''>('');

  useEffect(() => {
    if (!visible) return;
    setResult(null);
    setError('');
    setCopied('');
    setAllowReadOriginal(Boolean(initialAllowOriginal));
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visible, initialAllowOriginal, onClose]);

  const shareLinks = useMemo(() => {
    if (!result) return null;
    return {
      read: absoluteShareURL(result.readPath),
      collab: absoluteShareURL(result.collabPath),
    };
  }, [result]);

  useEffect(() => {
    if (!result || !shareLinks) {
      setQrImages({ read: '', collab: '' });
      return;
    }
    let alive = true;
    const options = {
      width: 720,
      margin: 2,
      errorCorrectionLevel: 'M' as const,
      color: { dark: '#0c0d0f', light: '#ffffff' },
    };
    void Promise.all([
      QRCode.toDataURL(shareLinks.read, options),
      QRCode.toDataURL(shareLinks.collab, options),
    ]).then(([read, collab]) => {
      if (alive) setQrImages({ read, collab });
    });
    return () => {
      alive = false;
    };
  }, [result, shareLinks]);

  if (!visible) return null;

  const generate = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await sharePhotoPlanApi(
        projectId,
        expiresInSeconds,
        allowReadOriginal
      );
      if (!response.data) throw response.error || new Error('生成分享链接失败');
      setResult(response.data);
    } catch (err) {
      setError(apiErrorText(err, '生成分享链接失败，请稍后重试'));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (kind: 'read' | 'collab', text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(kind);
      window.setTimeout(() => setCopied(''), 1600);
    } else {
      setError('浏览器未允许自动复制，请长按或手动选择链接复制');
    }
  };

  const downloadPNG = (dataUrl: string, filename: string) => {
    const [meta, base64] = dataUrl.split(',');
    const mime = meta.match(/data:([^;]+)/)?.[1] || 'image/png';
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    downloadBlob(new Blob([bytes], { type: mime }), filename);
  };

  const downloadSVG = async (text: string, filename: string) => {
    const svg = await QRCode.toString(text, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0c0d0f', light: '#ffffff' },
    });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="pp-share-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-share-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">SHARE THE STORY / 分享拍摄剧本</span>
            <h2 id="pp-share-title">二维码与分享链接</h2>
            <p>{projectTitle}</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        {!result ? (
          <div className="pp-share-config">
            <div className="pp-share-note">
              <strong>只保留两种权限</strong>
              <p>
                只读链接可查看剧本、故事板和现场视图；共创链接可修改镜头、张数、顺序与现场完成状态。没有评论、批注或投票入口。
              </p>
            </div>
            <div className="pp-share-options">
              <div className="pp-field">
                <span>链接有效期</span>
                <div className="pp-chip-group">
                  {EXPIRY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={expiresInSeconds === option.value ? 'is-active' : ''}
                      onClick={() => setExpiresInSeconds(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="pp-check-field">
                <input
                  type="checkbox"
                  checked={allowReadOriginal}
                  onChange={(event) => setAllowReadOriginal(event.target.checked)}
                />
                <span>
                  <strong>允许只读访客查看高清参考图</strong>
                  <small>默认关闭，只读链接只返回低分辨率缩略图。</small>
                </span>
              </label>
            </div>
            <div className="pp-share-warning">
              每次生成都会刷新两个 token，之前发出的只读和共创链接会立即失效。
            </div>
            {error && <div className="pp-alert is-danger">{error}</div>}
            <footer className="pp-modal-foot">
              <div />
              <div className="pp-modal-foot__right">
                <button type="button" className="pp-button is-ghost" onClick={onClose}>
                  取消
                </button>
                <button
                  type="button"
                  className="pp-button is-primary"
                  disabled={loading}
                  onClick={() => void generate()}
                >
                  {loading ? '正在生成安全链接…' : '生成二维码与链接'}
                </button>
              </div>
            </footer>
          </div>
        ) : (
          <div className="pp-share-result">
            {error && <div className="pp-alert is-danger">{error}</div>}
            <div className="pp-share-expiry">
              {result.expiresAt
                ? `有效期至 ${new Date(result.expiresAt * 1000).toLocaleString('zh-CN')}`
                : '永久有效'}
              {' · '}
              {result.allowReadOriginal ? '只读可看高清参考图' : '只读仅看缩略图'}
            </div>
            <div className="pp-qr-grid">
              {([
                {
                  kind: 'read' as const,
                  title: '只读分享',
                  label: '扫码查看 · 不可修改',
                  url: shareLinks!.read,
                  qr: qrImages.read,
                  content: shareLinks!.read,
                  color: 'is-read',
                },
                {
                  kind: 'collab' as const,
                  title: '共创分享',
                  label: '扫码共创 · 修改镜头与进度',
                  url: shareLinks!.collab,
                  qr: qrImages.collab,
                  content: shareLinks!.collab,
                  color: 'is-collab',
                },
              ]).map((item) => (
                <article key={item.kind} className={`pp-qr-card ${item.color}`}>
                  <div className="pp-qr-card__head">
                    <div>
                      <span className="pp-eyebrow">{item.kind === 'read' ? 'READ ONLY' : 'COLLABORATE'}</span>
                      <h3>{item.title}</h3>
                      <p>{item.label}</p>
                    </div>
                  </div>
                  <div className="pp-qr-frame">
                    {item.qr ? (
                      <img src={item.qr} alt={`${item.title}二维码`} />
                    ) : (
                      <span>正在绘制二维码…</span>
                    )}
                  </div>
                  <div className="pp-share-link">
                    <code>{item.url}</code>
                    <button
                      type="button"
                      className="pp-button is-small"
                      onClick={() => void handleCopy(item.kind, item.url)}
                    >
                      {copied === item.kind ? '已复制' : '复制'}
                    </button>
                  </div>
                  <div className="pp-qr-actions">
                    <button
                      type="button"
                      className="pp-button is-small is-ghost"
                      disabled={!item.qr}
                      onClick={() =>
                        downloadPNG(item.qr, `photo-plan-${item.kind}-qr.png`)
                      }
                    >
                      下载 PNG
                    </button>
                    <button
                      type="button"
                      className="pp-button is-small is-ghost"
                      onClick={() =>
                        void downloadSVG(
                          item.content,
                          `photo-plan-${item.kind}-qr.svg`
                        )
                      }
                    >
                      下载 SVG
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <footer className="pp-modal-foot">
              <button
                type="button"
                className="pp-text-button"
                onClick={() => setResult(null)}
              >
                重新设置有效期
              </button>
              <div className="pp-modal-foot__right">
                <button type="button" className="pp-button is-primary" onClick={onClose}>
                  完成
                </button>
              </div>
            </footer>
          </div>
        )}
      </section>
    </div>,
    document.body
  );
};

export default ShareDialog;
