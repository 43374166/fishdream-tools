import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { shareVideoPlanApi, videoApiError } from '../api';
import { downloadBlob } from '../../PhotoPlan/imageTools';
import type { ShareResult } from '../types';

interface Props {
  visible: boolean;
  projectId: string;
  projectTitle: string;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { value: 0, label: '永久有效' },
  { value: 24 * 3600, label: '1 天' },
  { value: 7 * 24 * 3600, label: '7 天' },
  { value: 30 * 24 * 3600, label: '30 天' },
];

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch { return false; }
}

const VideoShareDialog: React.FC<Props> = ({ visible, projectId, projectTitle, onClose }) => {
  const [expires, setExpires] = useState(7 * 24 * 3600);
  const [allowOriginal, setAllowOriginal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShareResult | null>(null);
  const [qr, setQr] = useState({ read: '', collab: '' });
  const [copied, setCopied] = useState<'read' | 'collab' | ''>('');

  useEffect(() => {
    if (!visible) return;
    setResult(null);
    setError('');
    setCopied('');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  const links = useMemo(() => {
    if (!result) return null;
    return {
      read: `${window.location.origin}${result.readPath}`,
      collab: `${window.location.origin}${result.collabPath}`,
    };
  }, [result]);

  useEffect(() => {
    if (!result || !links) return setQr({ read: '', collab: '' });
    let alive = true;
    const options = { width: 720, margin: 2, errorCorrectionLevel: 'M' as const, color: { dark: '#0c0d0f', light: '#ffffff' } };
    void Promise.all([QRCode.toDataURL(links.read, options), QRCode.toDataURL(links.collab, options)]).then(([read, collab]) => {
      if (alive) setQr({ read, collab });
    });
    return () => { alive = false; };
  }, [result, links]);

  if (!visible) return null;

  const generate = async () => {
    setLoading(true); setError('');
    try {
      const response = await shareVideoPlanApi(projectId, expires, allowOriginal);
      if (!response.data) throw response.error || new Error('生成分享链接失败');
      setResult(response.data);
    } catch (err) {
      setError(videoApiError(err, '生成视频分享链接失败'));
    } finally { setLoading(false); }
  };

  const downloadPNG = (dataUrl: string, filename: string) => {
    const [meta, content] = dataUrl.split(',');
    const mime = meta.match(/data:([^;]+)/)?.[1] || 'image/png';
    const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
    downloadBlob(new Blob([bytes], { type: mime }), filename);
  };

  const downloadSVG = async (text: string, filename: string) => {
    const svg = await QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0c0d0f', light: '#ffffff' } });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="pp-share-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <header className="pp-modal-head">
          <div><span className="pp-eyebrow">SHARE THE VIDEO / 分享视频策划</span><h2>二维码与分享链接</h2><p>{projectTitle}</p></div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">×</button>
        </header>
        {!result ? (
          <div className="pp-share-config">
            <div className="pp-share-note"><strong>只读与共创两种权限</strong><p>只读可看剧本、机位图和现场执行；共创可修改项目设定、角色、场景、镜头机位、台词、表情动作和完成状态。</p></div>
            <div className="pp-share-options">
              <div className="pp-field">
                <span>链接有效期</span>
                <div className="pp-chip-group">{EXPIRY_OPTIONS.map((opt) => <button key={opt.value} type="button" className={expires === opt.value ? 'is-active' : ''} onClick={() => setExpires(opt.value)}>{opt.label}</button>)}</div>
              </div>
              <label className="pp-check-field"><input type="checkbox" checked={allowOriginal} onChange={(e) => setAllowOriginal(e.target.checked)} /><span><strong>标记为允许查看完整项目</strong><small>默认只读访问仍不会返回内部用户或 token 字段。</small></span></label>
            </div>
            <div className="pp-share-warning">每次生成都会刷新只读和共创 token，旧链接立即失效。</div>
            {error && <div className="pp-alert is-danger">{error}</div>}
            <footer className="pp-modal-foot"><div /><div className="pp-modal-foot__right"><button type="button" className="pp-button is-ghost" onClick={onClose}>取消</button><button type="button" className="pp-button is-primary" disabled={loading} onClick={() => void generate()}>{loading ? '正在生成…' : '生成二维码与链接'}</button></div></footer>
          </div>
        ) : (
          <div className="pp-share-result">
            {error && <div className="pp-alert is-danger">{error}</div>}
            <div className="pp-share-expiry">{result.expiresAt ? `有效期至 ${new Date(result.expiresAt * 1000).toLocaleString('zh-CN')}` : '永久有效'}</div>
            <div className="pp-qr-grid">
              {([
                { kind: 'read' as const, title: '只读分享', label: '扫码查看 · 不可修改', url: links!.read, qr: qr.read, color: 'is-read' },
                { kind: 'collab' as const, title: '共创分享', label: '扫码共创 · 全量修改与执行', url: links!.collab, qr: qr.collab, color: 'is-collab' },
              ]).map((item) => (
                <article key={item.kind} className={`pp-qr-card ${item.color}`}>
                  <div className="pp-qr-card__head"><span className="pp-eyebrow">{item.kind === 'read' ? 'READ ONLY' : 'COLLABORATE'}</span><h3>{item.title}</h3><p>{item.label}</p></div>
                  <div className="pp-qr-frame">{item.qr ? <img src={item.qr} alt={`${item.title}二维码`} /> : <span>正在绘制二维码…</span>}</div>
                  <div className="pp-share-link"><code>{item.url}</code><button type="button" className="pp-button is-small" onClick={async () => { const ok = await copyText(item.url); if (ok) { setCopied(item.kind); setTimeout(() => setCopied(''), 1500); } }}>{copied === item.kind ? '已复制' : '复制'}</button></div>
                  <div className="pp-qr-actions"><button type="button" className="pp-button is-small is-ghost" disabled={!item.qr} onClick={() => downloadPNG(item.qr, `video-plan-${item.kind}-qr.png`)}>下载 PNG</button><button type="button" className="pp-button is-small is-ghost" onClick={() => void downloadSVG(item.url, `video-plan-${item.kind}-qr.svg`)}>下载 SVG</button></div>
                </article>
              ))}
            </div>
            <footer className="pp-modal-foot"><button type="button" className="pp-text-button" onClick={() => setResult(null)}>重新设置有效期</button><div className="pp-modal-foot__right"><button type="button" className="pp-button is-primary" onClick={onClose}>完成</button></div></footer>
          </div>
        )}
      </section>
    </div>,
    document.body
  );
};

export default VideoShareDialog;
