import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getSharedPhotoPlan } from './api';
import {
  cacheProjectAssets,
  getPendingMutation,
  getPlanSnapshot,
  removePlanSnapshot,
  shareScope,
} from './offlineStore';
import {
  canInstallPlanPWA,
  promptInstallPlanPWA,
  registerPlanServiceWorker,
} from './pwa';
import { usePhotoPlanTheme } from './usePhotoPlanTheme';
import { validateProjectDoc } from './schema';
import PlanWorkspace from './PlanWorkspace';
import type { ShareAccess } from './types';
import './photo-plan.scss';

const NICKNAME_KEY = 'fishdream.photoPlan.nickname';

interface LoadedShare {
  access: ShareAccess;
  project: ShareAccess['project'];
  baseProject: ShareAccess['project'];
  revision: number;
  updatedAt: string;
  dirty: boolean;
  expiresAt?: number;
  source: 'network' | 'offline';
}

interface FatalState {
  eyebrow: string;
  title: string;
  message: string;
}

function getStoredNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) || '';
  } catch {
    return '';
  }
}

function storeNickname(value: string) {
  try {
    localStorage.setItem(NICKNAME_KEY, value);
  } catch {
    // noop
  }
}

const SharePage: React.FC = () => {
  const { token = '' } = useParams();
  const { paletteId, setPaletteId } = usePhotoPlanTheme();
  const scope = useMemo(() => shareScope(token), [token]);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<FatalState | null>(null);
  const [loaded, setLoaded] = useState<LoadedShare | null>(null);
  const [nickname, setNickname] = useState(getStoredNickname);
  const [nicknameDraft, setNicknameDraft] = useState(getStoredNickname);
  const [nicknameConfirmed, setNicknameConfirmed] = useState(
    Boolean(getStoredNickname())
  );
  const [retryNonce, setRetryNonce] = useState(0);
  const [installReady, setInstallReady] = useState(canInstallPlanPWA());

  useEffect(() => {
    const onInstallReady = () => setInstallReady(true);
    window.addEventListener('photo-plan-install-ready', onInstallReady);
    void registerPlanServiceWorker();
    return () => window.removeEventListener('photo-plan-install-ready', onInstallReady);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setFatal(null);
      setLoaded(null);
      if (!token) {
        setFatal({
          eyebrow: 'INVALID LINK',
          title: '分享链接不完整',
          message: '请确认链接中的随机 token 完整后重试。',
        });
        setLoading(false);
        return;
      }
      const [snapshot, pending] = await Promise.all([
        getPlanSnapshot(scope),
        getPendingMutation(scope),
      ]);
      const offlineSnapshotUsable = (() => {
        if (!snapshot) return false;
        if (snapshot.expiresAt && Date.now() / 1000 > snapshot.expiresAt) return false;
        return true;
      })();

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (offlineSnapshotUsable && snapshot) {
          const checked = validateProjectDoc(snapshot.project);
          if (checked.ok) {
            if (alive) {
              setLoaded({
                access: {
                  project: checked.data,
                  permission: snapshot.permission === 'owner' ? 'read' : snapshot.permission,
                  revision: snapshot.revision,
                  updatedAt: snapshot.updatedAt,
                  serverTime: Math.floor(Date.now() / 1000),
                  expiresAt: snapshot.expiresAt,
                },
                project: checked.data,
                baseProject: snapshot.baseProject,
                revision: snapshot.revision,
                updatedAt: snapshot.updatedAt,
                dirty: false,
                expiresAt: snapshot.expiresAt,
                source: 'offline',
              });
            }
            setLoading(false);
            return;
          }
        }
        if (alive) {
          setFatal({
            eyebrow: 'OFFLINE',
            title: '当前离线，且本机还没有缓存',
            message: '请先联网打开一次分享链接；之后策划 JSON 和参考图会缓存到 IndexedDB，可离线刷新查看。',
          });
        }
        setLoading(false);
        return;
      }

      try {
        const envelope = await getSharedPhotoPlan(token);
        if (envelope.code === 200 && envelope.data) {
          const checked = validateProjectDoc(envelope.data.project);
          if (!checked.ok) throw new Error(checked.message);
          const access = { ...envelope.data, project: checked.data };
          let initialProject = checked.data;
          let initialBase = checked.data;
          let initialRevision = access.revision;
          let initialUpdatedAt = access.updatedAt;
          let initialDirty = false;
          if (access.permission === 'collaborate' && pending) {
            const pendingChecked = validateProjectDoc(pending.project);
            const baseChecked = validateProjectDoc(pending.baseProject);
            if (pendingChecked.ok) {
              initialProject = pendingChecked.data;
              initialBase = baseChecked.ok ? baseChecked.data : checked.data;
              initialRevision = pending.revision;
              initialDirty = true;
            }
          }
          if (alive) {
            setLoaded({
              access,
              project: initialProject,
              baseProject: initialBase,
              revision: initialRevision,
              updatedAt: initialUpdatedAt,
              dirty: initialDirty,
              expiresAt: access.expiresAt,
              source: 'network',
            });
          }
          return;
        }
        if (envelope.code === 410) {
          await removePlanSnapshot(scope);
          if (alive) {
            setFatal({
              eyebrow: 'LINK EXPIRED',
              title: '分享链接已过期',
              message: '策划作者设置了有效期。请联系作者重新生成分享二维码。',
            });
          }
          return;
        }
        if (envelope.code === 403 || envelope.code === 404) {
          await removePlanSnapshot(scope);
          if (alive) {
            setFatal({
              eyebrow: 'NOT FOUND',
              title: '分享链接不存在或已刷新',
              message: '如果作者刚刚重新生成二维码，旧链接会立即失效，请扫描最新二维码。',
            });
          }
          return;
        }
        if (envelope.code >= 500 && offlineSnapshotUsable && snapshot) {
          const checked = validateProjectDoc(snapshot.project);
          if (checked.ok) {
            if (alive) {
              setLoaded({
                access: {
                  project: checked.data,
                  permission: snapshot.permission === 'owner' ? 'read' : snapshot.permission,
                  revision: snapshot.revision,
                  updatedAt: snapshot.updatedAt,
                  serverTime: Math.floor(Date.now() / 1000),
                  expiresAt: snapshot.expiresAt,
                },
                project: checked.data,
                baseProject: snapshot.baseProject,
                revision: snapshot.revision,
                updatedAt: snapshot.updatedAt,
                dirty: false,
                expiresAt: snapshot.expiresAt,
                source: 'offline',
              });
            }
            return;
          }
        }
        if (alive) {
          setFatal({
            eyebrow: 'SHARE UNAVAILABLE',
            title: '暂时无法读取分享内容',
            message: envelope.msg || '请稍后重试，或联系策划作者重新生成分享链接。',
          });
        }
      } catch {
        if (offlineSnapshotUsable && snapshot) {
          const checked = validateProjectDoc(snapshot.project);
          if (checked.ok && alive) {
            setLoaded({
              access: {
                project: checked.data,
                permission: snapshot.permission === 'owner' ? 'read' : snapshot.permission,
                revision: snapshot.revision,
                updatedAt: snapshot.updatedAt,
                serverTime: Math.floor(Date.now() / 1000),
                expiresAt: snapshot.expiresAt,
              },
              project: checked.data,
              baseProject: snapshot.baseProject,
              revision: snapshot.revision,
              updatedAt: snapshot.updatedAt,
              dirty: false,
              expiresAt: snapshot.expiresAt,
              source: 'offline',
            });
          }
        } else if (alive) {
          setFatal({
            eyebrow: 'CONNECTION LOST',
            title: '暂时无法连接分享服务',
            message: '请检查网络后重试。若本机已缓存该策划，断网也可继续打开。',
          });
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [token, scope, retryNonce]);

  const confirmNickname = (event: React.FormEvent) => {
    event.preventDefault();
    const value = nicknameDraft.trim().slice(0, 40);
    if (!value) return;
    storeNickname(value);
    setNickname(value);
    setNicknameConfirmed(true);
  };

  const handleSyncSuccess = useCallback(
    (project: ShareAccess['project'], revision: number, updatedAt: string) => {
      setLoaded((current) =>
        current
          ? {
              ...current,
              project,
              baseProject: project,
              revision,
              updatedAt,
              dirty: false,
              source: 'network',
              access: {
                ...current.access,
                project,
                revision,
                updatedAt,
              },
            }
          : current
      );
    },
    []
  );

  useEffect(() => {
    if (!loaded) return;
    void cacheProjectAssets(loaded.project);
  }, [loaded]);

  if (loading) {
    return (
      <div className="pp-share-standalone">
        <div className="pp-share-loading">
          <span className="pp-brand-mark">FS</span>
          <strong>正在读取拍摄剧本</strong>
          <p>检查分享权限与离线缓存…</p>
        </div>
      </div>
    );
  }

  if (fatal || !loaded) {
    return (
      <div className="pp-share-standalone">
        <div className="pp-share-error">
          <span className="pp-brand-mark">FS</span>
          <span className="pp-eyebrow">{fatal?.eyebrow || 'SHARE ERROR'}</span>
          <h1>{fatal?.title || '无法打开分享'}</h1>
          <p>{fatal?.message || '请稍后重试。'}</p>
          <button type="button" className="pp-button is-primary" onClick={() => setRetryNonce((value) => value + 1)}>
            重新加载
          </button>
        </div>
      </div>
    );
  }

  const permission = loaded.access.permission;
  if (permission === 'collaborate' && !nicknameConfirmed) {
    return (
      <div className="pp-share-standalone">
        <form className="pp-nickname-gate" onSubmit={confirmNickname}>
          <span className="pp-brand-mark">FS</span>
          <span className="pp-eyebrow">COLLABORATE MODE / 共创模式</span>
          <h1>{loaded.project.title}</h1>
          <p>这是共创链接。你可以增删改镜头、调整顺序、修改张数并同步现场完成状态。开始前请留下一个昵称。</p>
          <label className="pp-field">
            <span>共创昵称</span>
            <input
              value={nicknameDraft}
              onChange={(event) => setNicknameDraft(event.target.value)}
              placeholder="例如：摄影师小林"
              maxLength={40}
              autoFocus
            />
          </label>
          <button type="submit" className="pp-button is-primary" disabled={!nicknameDraft.trim()}>
            进入共创模式
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="pp-page pp-page--share">
      <PlanWorkspace
        key={`${token}:${permission}`}
        initialProject={loaded.project}
        initialBaseProject={loaded.baseProject}
        initialRevision={loaded.revision}
        initialUpdatedAt={loaded.updatedAt}
        initialDirty={loaded.dirty}
        initialExpiresAt={loaded.expiresAt}
        permission={permission}
        scope={scope}
        shareToken={permission === 'collaborate' ? token : undefined}
        nickname={permission === 'collaborate' ? nickname : undefined}
        paletteId={paletteId}
        onPaletteChange={setPaletteId}
        onSyncSuccess={handleSyncSuccess}
      />
      {installReady && (
        <button
          type="button"
          className="pp-install-fab"
          onClick={() => void promptInstallPlanPWA()}
        >
          添加到主屏幕
        </button>
      )}
    </div>
  );
};

export default SharePage;
