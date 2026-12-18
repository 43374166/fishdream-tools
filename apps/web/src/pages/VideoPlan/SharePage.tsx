import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getSharedVideoPlan } from './api';
import { getVideoMutation, getVideoSnapshot, removeVideoSnapshot, videoShareScope } from './offlineStore';
import { canInstallPlanPWA, promptInstallPlanPWA, registerPlanServiceWorker } from '../PhotoPlan/pwa';
import { usePhotoPlanTheme } from '../PhotoPlan/usePhotoPlanTheme';
import { validateVideoProject } from './schema';
import VideoPlanWorkspace from './VideoPlanWorkspace';
import type { ShareAccess } from './types';
import './video-plan.scss';

const NICKNAME_KEY = 'fishdream.videoPlan.nickname';

interface Loaded {
  access: ShareAccess;
  project: ShareAccess['project'];
  baseProject: ShareAccess['project'];
  revision: number;
  updatedAt: string;
  dirty: boolean;
  expiresAt?: number;
  source: 'network' | 'offline';
}

const SharePage: React.FC = () => {
  const { token = '' } = useParams();
  const scope = useMemo(() => videoShareScope(token), [token]);
  const { paletteId, setPaletteId } = usePhotoPlanTheme();
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<{ title: string; message: string; eyebrow: string } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [nickname, setNickname] = useState(() => { try { return localStorage.getItem(NICKNAME_KEY) || ''; } catch { return ''; } });
  const [nicknameDraft, setNicknameDraft] = useState(nickname);
  const [nicknameConfirmed, setNicknameConfirmed] = useState(Boolean(nickname));
  const [retry, setRetry] = useState(0);
  const [installReady, setInstallReady] = useState(canInstallPlanPWA());

  useEffect(() => {
    const onReady = () => setInstallReady(true);
    window.addEventListener('photo-plan-install-ready', onReady);
    void registerPlanServiceWorker();
    return () => window.removeEventListener('photo-plan-install-ready', onReady);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true); setFatal(null); setLoaded(null);
      if (!token) { setFatal({ eyebrow: 'INVALID', title: '分享链接不完整', message: '请重新扫描二维码或检查链接。' }); setLoading(false); return; }
      const [snapshot, pending] = await Promise.all([getVideoSnapshot(scope), getVideoMutation(scope)]);
      const snapshotUsable = Boolean(snapshot && (!snapshot.expiresAt || Date.now() / 1000 <= snapshot.expiresAt));
      const useOffline = async (source: 'offline') => {
        if (!snapshot || !snapshotUsable) return false;
        const checked = validateVideoProject(snapshot.project);
        if (!checked.ok) return false;
        if (alive) setLoaded({
          access: { project: checked.data, permission: snapshot.permission === 'owner' ? 'read' : snapshot.permission, revision: snapshot.revision, updatedAt: snapshot.updatedAt, serverTime: Math.floor(Date.now() / 1000), expiresAt: snapshot.expiresAt },
          project: checked.data, baseProject: snapshot.baseProject, revision: snapshot.revision,
          updatedAt: snapshot.updatedAt, dirty: false, expiresAt: snapshot.expiresAt, source,
        });
        return true;
      };
      if (!navigator.onLine) {
        if (!(await useOffline('offline'))) setFatal({ eyebrow: 'OFFLINE', title: '当前离线，且本机尚未缓存', message: '请先联网打开一次该视频策划，再离线使用。' });
        setLoading(false); return;
      }
      try {
        const envelope = await getSharedVideoPlan(token);
        if (envelope.code === 200 && envelope.data) {
          const checked = validateVideoProject(envelope.data.project);
          if (!checked.ok) throw new Error(checked.message);
          const access = { ...envelope.data, project: checked.data };
          let initialProject = checked.data;
          let initialBase = checked.data;
          let initialRev = access.revision;
          let initialDirty = false;
          if (access.permission === 'collaborate' && pending) {
            const p = validateVideoProject(pending.project);
            const b = validateVideoProject(pending.baseProject);
            if (p.ok) { initialProject = p.data; initialBase = b.ok ? b.data : checked.data; initialRev = pending.revision; initialDirty = true; }
          }
          if (alive) setLoaded({ access, project: initialProject, baseProject: initialBase, revision: initialRev, updatedAt: access.updatedAt, dirty: initialDirty, expiresAt: access.expiresAt, source: 'network' });
          return;
        }
        if (envelope.code === 410) { await removeVideoSnapshot(scope); if (alive) setFatal({ eyebrow: 'EXPIRED', title: '分享链接已过期', message: '请联系作者重新生成视频策划二维码。' }); return; }
        if (envelope.code === 403 || envelope.code === 404) { await removeVideoSnapshot(scope); if (alive) setFatal({ eyebrow: 'NOT FOUND', title: '分享链接不存在或已刷新', message: '如果作者重新生成过二维码，旧链接会立即失效。' }); return; }
        if (envelope.code >= 500 && (await useOffline('offline'))) return;
        if (alive) setFatal({ eyebrow: 'UNAVAILABLE', title: '暂时无法读取视频策划', message: envelope.msg });
      } catch {
        if (!(await useOffline('offline'))) if (alive) setFatal({ eyebrow: 'OFFLINE', title: '网络连接失败', message: '请检查网络，或先联网打开一次以生成本机缓存。' });
      } finally { if (alive) setLoading(false); }
    };
    void load();
    return () => { alive = false; };
  }, [token, scope, retry]);

  const onSyncSuccess = useCallback((project: ShareAccess['project'], revision: number, updatedAt: string) => {
    setLoaded((old) => old ? {
      ...old, project, baseProject: project, revision, updatedAt, dirty: false, source: 'network',
      access: { ...old.access, project, revision, updatedAt },
    } : old);
  }, []);

  if (loading) return <div className="pp-share-standalone"><div className="pp-share-loading"><span className="pp-brand-mark">VP</span><strong>正在读取视频策划</strong><p>检查分享权限与离线缓存…</p></div></div>;
  if (fatal || !loaded) return <div className="pp-share-standalone"><div className="pp-share-error"><span className="pp-brand-mark">VP</span><span className="pp-eyebrow">{fatal?.eyebrow || 'SHARE ERROR'}</span><h1>{fatal?.title || '无法打开分享'}</h1><p>{fatal?.message}</p><button type="button" className="pp-button is-primary" onClick={() => setRetry((v) => v + 1)}>重新加载</button></div></div>;

  const permission = loaded.access.permission;
  if (permission === 'collaborate' && !nicknameConfirmed) {
    return (
      <div className="pp-share-standalone">
        <form className="pp-nickname-gate" onSubmit={(e) => {
          e.preventDefault();
          const value = nicknameDraft.trim().slice(0, 40);
          if (!value) return;
          setNickname(value); setNicknameConfirmed(true);
          try { localStorage.setItem(NICKNAME_KEY, value); } catch { /* noop */ }
        }}>
          <span className="pp-brand-mark">VP</span><span className="pp-eyebrow">COLLABORATE MODE / 共创模式</span>
          <h1>{loaded.project.title}</h1>
          <p>这是视频策划共创链接。你可以修改视频设定、角色、场景、镜头机位、站位、台词、表情、动作与拍摄进度。开始前请留下昵称。</p>
          <label className="pp-field"><span>共创昵称</span><input value={nicknameDraft} onChange={(e) => setNicknameDraft(e.target.value)} placeholder="例如：导演小林" maxLength={40} autoFocus /></label>
          <button type="submit" className="pp-button is-primary" disabled={!nicknameDraft.trim()}>进入共创模式</button>
        </form>
      </div>
    );
  }

  return (
    <div className="pp-page pp-page--share vp-page">
      <VideoPlanWorkspace
        key={`${token}:${permission}`} initialProject={loaded.project} initialBaseProject={loaded.baseProject}
        initialRevision={loaded.revision} initialUpdatedAt={loaded.updatedAt} initialDirty={loaded.dirty}
        initialExpiresAt={loaded.expiresAt} permission={permission} scope={scope}
        shareToken={permission === 'collaborate' ? token : undefined}
        nickname={permission === 'collaborate' ? nickname : undefined}
        paletteId={paletteId} onPaletteChange={setPaletteId} onSyncSuccess={onSyncSuccess}
      />
      {installReady && <button type="button" className="pp-install-fab" onClick={() => void promptInstallPlanPWA()}>添加到主屏幕</button>}
    </div>
  );
};

export default SharePage;
