import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { videoPlanToMarkdown } from '@/common/planMarkdown';
import PlanMarkdownImportActions from '@/components/PlanMarkdownImportActions';
import PlanPalettePicker from '../PhotoPlan/components/PlanPalettePicker';
import { registerPlanServiceWorker } from '../PhotoPlan/pwa';
import {
  saveSharedVideoPlan,
  updateVideoPlanApi,
  videoApiError,
} from './api';
import {
  clearVideoMutation,
  putVideoMutation,
  putVideoSnapshot,
} from './offlineStore';
import { normalizeVideoDoc, validateVideoProject } from './schema';
import type {
  PlanPermission,
  ProjectDoc,
  Quota,
  Role,
  Scene,
  ShareAccess,
  ShareStatus,
  Shot,
  SyncState,
  WorkspaceView,
} from './types';
import VideoScriptView from './views/VideoScriptView';
import BlockingView from './views/BlockingView';
import VideoFieldView from './views/VideoFieldView';
import VideoShotEditorModal from './components/VideoShotEditorModal';
import VideoProjectSettingsModal from './components/VideoProjectSettingsModal';
import VideoRoleEditorModal from './components/VideoRoleEditorModal';
import VideoSceneEditorModal from './components/VideoSceneEditorModal';
import VideoShareDialog from './components/VideoShareDialog';
import { getPlanQuotaWorkspaceText } from '@/components/MembershipEntitlement';
import { useLoginGuard } from '@/hooks/useLoginGuard';

interface Props {
  initialProject: ProjectDoc;
  initialRevision: number;
  initialUpdatedAt?: string;
  initialBaseProject?: ProjectDoc;
  initialDirty?: boolean;
  initialExpiresAt?: number;
  permission: PlanPermission;
  scope: string;
  guestMode?: boolean;
  shareToken?: string;
  nickname?: string;
  initialShareStatus?: ShareStatus;
  quota?: Quota;
  paletteId: string;
  onPaletteChange: (id: string) => void;
  onSyncSuccess?: (project: ProjectDoc, revision: number, updatedAt: string) => void;
  onBack?: () => void;
  onOpenProjects?: () => void;
  onNewPlan?: () => void;
}

const FIELD_THEME_KEY = 'fishdream.videoPlan.fieldLightMode';
const IMMERSIVE_KEY = 'fishdream.videoPlan.immersive';

function safeProject(doc: ProjectDoc): ProjectDoc {
  const checked = validateVideoProject(doc);
  return checked.ok ? checked.data : normalizeVideoDoc(doc);
}

function newShot(project: ProjectDoc, sceneId?: string): Shot {
  const scene = project.scenes.find((item) => item.id === sceneId) || project.scenes[0];
  const role = project.roles[0];
  return {
    id: `vsh_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    sceneId: scene.id,
    title: '新增视频镜头',
    roleIds: [role.id],
    primaryRoleId: role.id,
    durationSec: 4,
    shotSize: '中景',
    cameraAngle: '平视',
    cameraMovement: '固定',
    focalLength: 50,
    cameraPosition: `${scene.location}正面机位，距离人物约 2 米`,
    blocking: {
      cameraX: 50,
      cameraY: 88,
      cameraFacing: '上',
      fov: 56,
      subjects: [{ roleId: role.id, x: 50, y: 48, facing: '下', movement: '原地' }],
    },
    action: '角色完成一个清晰动作，并停半拍。',
    expression: '平静',
    expressionCue: '眼神明确，动作自然，不要刻意看镜头。',
    dialogue: [],
    sound: '环境声铺底，对白清晰。',
    lighting: '人物与背景保持层次。',
    note: '保留视线方向的空间。',
    plannedTakes: 2,
    completedTakes: 0,
    checked: false,
  };
}

function syncLabel(state: SyncState, online: boolean, guestMode = false): string {
  if (guestMode) return '游客模式 · 本地已保存';
  if (!online) return '离线使用 · 本地已保存';
  if (state === 'saving') return '正在同步…';
  if (state === 'dirty') return '有本地修改待保存';
  if (state === 'conflict') return '发现协作冲突';
  if (state === 'error') return '同步失败，本地已保留';
  return '已同步';
}

const VideoPlanWorkspace: React.FC<Props> = ({
  initialProject, initialRevision, initialUpdatedAt = '', initialBaseProject,
  initialDirty = false, initialExpiresAt, permission, scope, guestMode = false, shareToken, nickname,
  quota, paletteId, onPaletteChange, onSyncSuccess, onBack,
  onOpenProjects, onNewPlan,
}) => {
  const navigate = useNavigate();
  const { requireLogin } = useLoginGuard();
  const initialDoc = useMemo(() => safeProject(initialProject), [initialProject]);
  const initialBase = useMemo(() => safeProject(initialBaseProject || initialProject), [initialBaseProject, initialProject]);
  const [project, setProject] = useState(initialDoc);
  const [revision, setRevision] = useState(initialRevision);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [view, setView] = useState<WorkspaceView>('script');
  const [syncState, setSyncState] = useState<SyncState>(initialDirty ? (navigator.onLine ? 'dirty' : 'offline') : 'synced');
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [shotModal, setShotModal] = useState<{ visible: boolean; mode: 'add' | 'edit'; shot: Shot | null }>({ visible: false, mode: 'edit', shot: null });
  const [projectSettingsVisible, setProjectSettingsVisible] = useState(false);
  const [roleModal, setRoleModal] = useState<{ visible: boolean; mode: 'add' | 'edit'; role: Role | null }>({ visible: false, mode: 'edit', role: null });
  const [sceneModal, setSceneModal] = useState<{ visible: boolean; mode: 'add' | 'edit'; scene: Scene | null }>({ visible: false, mode: 'edit', scene: null });
  const [shareVisible, setShareVisible] = useState(false);
  const [conflict, setConflict] = useState<ShareAccess | null>(null);
  const [notice, setNotice] = useState<{ type: string; text: string } | null>(null);
  const [immersive, setImmersive] = useState(() => { try { return localStorage.getItem(IMMERSIVE_KEY) === '1'; } catch { return false; } });
  const [fieldLight, setFieldLight] = useState(() => { try { return localStorage.getItem(FIELD_THEME_KEY) === 'light'; } catch { return false; } });

  const projectRef = useRef(project);
  const exportMarkdown = useMemo(
    () => videoPlanToMarkdown(project),
    [project]
  );
  const baseRef = useRef(initialBase);
  const revisionRef = useRef(revision);
  const updatedRef = useRef(updatedAt);
  const permissionRef = useRef(permission);
  const nicknameRef = useRef(nickname || '共创访客');
  const savingRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const editable = permission !== 'read';

  const notify = useCallback((type: string, text: string, duration = 3200) => {
    setNotice({ type, text });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), duration);
  }, []);

  const saveSnapshot = useCallback((next: ProjectDoc, nextRev: number, base: ProjectDoc, dirty: boolean) => {
    void putVideoSnapshot({
      scope, project: next, permission: permissionRef.current, revision: nextRev,
      baseProject: base, nickname: nicknameRef.current, updatedAt: updatedRef.current,
      cachedAt: Date.now(), expiresAt: initialExpiresAt, dirty,
    });
  }, [scope, initialExpiresAt]);

  const queueMutation = useCallback((next: ProjectDoc, baseRevision: number, base: ProjectDoc) => {
    void putVideoMutation({
      scope, project: next, permission: permissionRef.current, revision: baseRevision,
      baseProject: base, nickname: nicknameRef.current, updatedAt: updatedRef.current,
      cachedAt: Date.now(), dirty: true,
    }, nicknameRef.current);
  }, [scope]);

  const syncNow = useCallback(async (strategy: 'reject' | 'merge' | 'overwrite' = 'reject', silent = false): Promise<boolean> => {
    if (!editable || savingRef.current || guestMode) return false;
    if (!navigator.onLine) { setOnline(false); setSyncState('offline'); return false; }
    savingRef.current = true;
    setSyncState('saving');
    const toSave = projectRef.current;
    const base = baseRef.current;
    const baseRevision = revisionRef.current;
    try {
      if (permissionRef.current === 'owner') {
        const response = await updateVideoPlanApi(toSave.id, toSave, baseRevision);
        if (!response.data) throw response.error || new Error('保存失败');
        const saved = safeProject(response.data.project);
        projectRef.current = saved;
        baseRef.current = saved;
        revisionRef.current = response.data.revision;
        updatedRef.current = response.data.updatedAt || '';
        setProject(saved);
        setRevision(response.data.revision);
        setUpdatedAt(response.data.updatedAt || '');
        await clearVideoMutation(scope);
        saveSnapshot(saved, response.data.revision, saved, false);
        setSyncState('synced');
        setOnline(true);
        onSyncSuccess?.(saved, response.data.revision, response.data.updatedAt || '');
        if (!silent) notify('success', '视频策划已保存');
        return true;
      }
      if (!shareToken) throw new Error('缺少共创凭证');
      const envelope = await saveSharedVideoPlan(shareToken, { project: toSave, baseRevision, baseProject: base, strategy, nickname: nicknameRef.current });
      if (envelope.code === 200 && envelope.data) {
        const saved = safeProject(envelope.data.project);
        projectRef.current = saved;
        baseRef.current = saved;
        revisionRef.current = envelope.data.revision;
        updatedRef.current = envelope.data.updatedAt;
        setProject(saved);
        setRevision(envelope.data.revision);
        setUpdatedAt(envelope.data.updatedAt);
        await clearVideoMutation(scope);
        saveSnapshot(saved, envelope.data.revision, saved, false);
        setConflict(null);
        setSyncState('synced');
        onSyncSuccess?.(saved, envelope.data.revision, envelope.data.updatedAt);
        if (!silent) notify('success', `共创修改已保存 · 版本 ${envelope.data.revision}`);
        return true;
      }
      if ((envelope.httpStatus === 409 || envelope.code === 409) && envelope.data) {
        setConflict(envelope.data);
        setSyncState('conflict');
        notify('warning', '其他人更新了策划，请选择合并或覆盖', 5000);
        return false;
      }
      if ([403, 404, 410].includes(envelope.code)) {
        setSyncState('error');
        notify('danger', envelope.msg || '分享链接已失效或无权修改', 6000);
        return false;
      }
      throw new Error(envelope.msg || '保存失败');
    } catch (error) {
      const status = (error as any)?.response?.status;
      const code = Number((error as any)?.response?.data?.code);
      if (permissionRef.current === 'owner' && (status === 409 || code === 409)) {
        setSyncState('error');
        notify('warning', '策划已在其他窗口更新，请刷新后重试', 6000);
      } else {
        const isOnline = navigator.onLine;
        setOnline(isOnline);
        setSyncState(isOnline ? 'error' : 'offline');
        notify(isOnline ? 'danger' : 'info', isOnline ? videoApiError(error, '保存失败，修改已保存在本机') : '当前离线，修改已写入 IndexedDB', 4200);
      }
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [editable, guestMode, initialExpiresAt, notify, onSyncSuccess, saveSnapshot, scope, shareToken]);

  const scheduleSync = useCallback(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void syncNow('reject', true);
    }, 950);
  }, [syncNow]);

  const applyLocal = useCallback((updater: (current: ProjectDoc) => ProjectDoc) => {
    if (!editable) return;
    const next = safeProject(updater(projectRef.current));
    projectRef.current = next;
    setProject(next);
    if (!guestMode) queueMutation(next, revisionRef.current, baseRef.current);
    saveSnapshot(next, revisionRef.current, baseRef.current, true);
    const isOnline = navigator.onLine;
    setOnline(isOnline);
    if (guestMode) {
      setSyncState('synced');
      return;
    }
    setSyncState(isOnline ? 'dirty' : 'offline');
    if (isOnline) scheduleSync();
  }, [editable, guestMode, queueMutation, saveSnapshot, scheduleSync]);

  const patchShot = useCallback((id: string, patch: Partial<Shot>) => {
    applyLocal((current) => ({
      ...current,
      shots: current.shots.map((shot) => {
        if (shot.id !== id) return shot;
        const next = { ...shot, ...patch };
        next.plannedTakes = Math.max(1, Math.min(5, Math.trunc(next.plannedTakes || 1)));
        next.completedTakes = Math.max(0, Math.min(next.plannedTakes, Math.trunc(next.completedTakes || 0)));
        return next;
      }),
    }));
  }, [applyLocal]);

  const moveShot = useCallback((shotId: string, targetSceneId: string, beforeId?: string) => {
    applyLocal((current) => {
      const moving = current.shots.find((shot) => shot.id === shotId);
      if (!moving) return current;
      const rest = current.shots.filter((shot) => shot.id !== shotId);
      const moved = {
        ...moving,
        sceneId: targetSceneId,
        blocking: {
          ...moving.blocking,
          subjects: moving.blocking.subjects.map((subject) =>
            subject.roleId === moving.primaryRoleId && moving.sceneId !== targetSceneId
              ? { ...subject }
              : subject
          ),
        },
      };
      if (beforeId) {
        const index = rest.findIndex((shot) => shot.id === beforeId);
        if (index >= 0) { rest.splice(index, 0, moved); return { ...current, shots: rest }; }
      }
      const sceneIndex = current.scenes.findIndex((scene) => scene.id === targetSceneId);
      const later = new Set(current.scenes.slice(sceneIndex + 1).map((scene) => scene.id));
      const insertAt = rest.findIndex((shot) => later.has(shot.sceneId));
      if (insertAt >= 0) rest.splice(insertAt, 0, moved); else rest.push(moved);
      return { ...current, shots: rest };
    });
  }, [applyLocal]);

  const submitShot = useCallback((nextShot: Shot) => {
    applyLocal((current) => {
      const exists = current.shots.some((shot) => shot.id === nextShot.id);
      return { ...current, shots: exists ? current.shots.map((shot) => shot.id === nextShot.id ? nextShot : shot) : [...current.shots, nextShot] };
    });
    setShotModal({ visible: false, mode: 'edit', shot: null });
    notify('info', '视频镜头已更新，正在同步');
  }, [applyLocal, notify]);

  const deleteShot = useCallback((id: string) => {
    applyLocal((current) => ({ ...current, shots: current.shots.filter((shot) => shot.id !== id) }));
    setShotModal({ visible: false, mode: 'edit', shot: null });
    notify('info', '视频镜头已删除');
  }, [applyLocal, notify]);

  const saveProjectSettings = useCallback((next: ProjectDoc) => {
    applyLocal(() => next);
    setProjectSettingsVisible(false);
    notify('info', '视频主题设定已更新');
  }, [applyLocal, notify]);

  const submitRole = useCallback((role: Role) => {
    applyLocal((current) => ({
      ...current,
      roles: current.roles.some((item) => item.id === role.id) ? current.roles.map((item) => item.id === role.id ? role : item) : [...current.roles, role],
    }));
    setRoleModal({ visible: false, mode: 'edit', role: null });
    notify('info', '视频角色已更新');
  }, [applyLocal, notify]);

  const deleteRole = useCallback((id: string) => {
    applyLocal((current) => {
      if (current.roles.length <= 1) return current;
      const roles = current.roles.filter((role) => role.id !== id);
      const fallback = roles[0].id;
      return {
        ...current,
        roles,
        shots: current.shots.map((shot) => {
          if (!shot.roleIds.includes(id)) return shot;
          let roleIds = shot.roleIds.filter((roleId) => roleId !== id);
          if (!roleIds.length) roleIds = [fallback];
          let subjects = shot.blocking.subjects.filter((subject) => subject.roleId !== id);
          roleIds.forEach((roleId, index) => {
            if (!subjects.some((s) => s.roleId === roleId)) subjects.push({ roleId, x: 44 + index * 18, y: 50, facing: '下', movement: '原地' });
          });
          return {
            ...shot,
            roleIds,
            primaryRoleId: shot.primaryRoleId === id ? roleIds[0] : shot.primaryRoleId,
            blocking: { ...shot.blocking, subjects },
            dialogue: shot.dialogue.filter((line) => line.roleId !== id),
          };
        }),
      };
    });
    setRoleModal({ visible: false, mode: 'edit', role: null });
    notify('info', '角色已删除，镜头中的绑定已自动更新');
  }, [applyLocal, notify]);

  const submitScene = useCallback((scene: Scene) => {
    applyLocal((current) => ({
      ...current,
      scenes: current.scenes.some((item) => item.id === scene.id) ? current.scenes.map((item) => item.id === scene.id ? scene : item) : [...current.scenes, scene],
    }));
    setSceneModal({ visible: false, mode: 'edit', scene: null });
    notify('info', '视频场景已更新');
  }, [applyLocal, notify]);

  const deleteScene = useCallback((id: string) => {
    applyLocal((current) => {
      if (current.scenes.length <= 1) return current;
      const scenes = current.scenes.filter((scene) => scene.id !== id);
      const fallback = scenes[0].id;
      return { ...current, scenes, shots: current.shots.map((shot) => shot.sceneId === id ? { ...shot, sceneId: fallback } : shot) };
    });
    setSceneModal({ visible: false, mode: 'edit', scene: null });
    notify('info', '场景已删除，场景内镜头已转移');
  }, [applyLocal, notify]);

  const acceptConflict = useCallback(async (strategy: 'merge' | 'overwrite') => {
    if (savingRef.current) return;
    setConflict(null);
    await syncNow(strategy, false);
  }, [syncNow]);

  const discardLocal = useCallback(async () => {
    if (!conflict) return;
    const server = safeProject(conflict.project);
    projectRef.current = server;
    baseRef.current = server;
    revisionRef.current = conflict.revision;
    updatedRef.current = conflict.updatedAt;
    setProject(server);
    setRevision(conflict.revision);
    setUpdatedAt(conflict.updatedAt);
    setConflict(null);
    await clearVideoMutation(scope);
    saveSnapshot(server, conflict.revision, server, false);
    setSyncState('synced');
    notify('info', '已放弃本地修改并载入最新版本');
  }, [conflict, notify, saveSnapshot, scope]);

  useEffect(() => {
    void registerPlanServiceWorker();
    saveSnapshot(initialDoc, initialRevision, initialBase, initialDirty);
    if (initialDirty && !guestMode) void syncNow('reject', true);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onOnline = () => { setOnline(true); if (editable && !guestMode) void syncNow('reject', true); };
    const onOffline = () => { setOnline(false); if (editable) setSyncState('offline'); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, [editable, guestMode, syncNow]);

  useEffect(() => {
    document.body.classList.toggle('pp-immersive-active', immersive);
    try { localStorage.setItem(IMMERSIVE_KEY, immersive ? '1' : '0'); } catch { /* noop */ }
    return () => document.body.classList.remove('pp-immersive-active');
  }, [immersive]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const previous = el.style.scrollBehavior;
    el.style.scrollBehavior = 'auto';
    el.scrollTop = 0;
    el.style.scrollBehavior = previous;
  }, [view]);

  const toggleFieldTheme = () => {
    setFieldLight((value) => {
      const next = !value;
      try { localStorage.setItem(FIELD_THEME_KEY, next ? 'light' : 'dark'); } catch { /* noop */ }
      return next;
    });
  };

  const roleNames = project.roles.map((role) => role.name).join(' · ');
  const sceneNames = project.scenes.map((scene) => scene.name).join(' · ');
  const syncTone = !online || syncState === 'offline' ? 'offline' : syncState === 'saving' ? 'saving' : ['conflict', 'error'].includes(syncState) ? 'error' : syncState === 'dirty' ? 'dirty' : 'synced';
  const showManualSave = editable && !guestMode && syncTone !== 'synced' && syncTone !== 'saving';

  return (
    <div className={`pp-workspace vp-workspace pp-permission-${permission}`}>
      {!immersive && (
        <header className="pp-workbar">
          <div className="pp-workbar__brand">
            {onBack && <button type="button" className="pp-back-button" onClick={onBack}>← 全部策划</button>}
            <div className="pp-brand-lockup">
              <span className="pp-brand-mark">VP</span>
              <div>
                <div className="pp-workbar__title-line"><h1>{project.title}</h1>{permission === 'read' && <span className="pp-mode-badge is-read">只读分享</span>}{permission === 'collaborate' && <span className="pp-mode-badge is-collab">共创模式{nickname ? ` · ${nickname}` : ''}</span>}{permission === 'owner' && <span className="pp-mode-badge">视频工作台</span>}</div>
                <p title={`${roleNames} / ${sceneNames}`}>角色：{roleNames || '—'} <i>／</i> 场景：{sceneNames || '—'}</p>
              </div>
            </div>
          </div>
          <nav className="pp-view-tabs" aria-label="视频策划视图">
            {([['script', '视频剧本', '01'], ['blocking', '机位占位', '02'], ['field', '现场执行', '03']] as Array<[WorkspaceView, string, string]>).map(([key, label, index]) => (
              <button key={key} type="button" className={view === key ? 'is-active' : ''} onClick={() => setView(key)}><span>{index}</span>{label}</button>
            ))}
          </nav>
          <div className="pp-workbar__actions">
            <PlanPalettePicker paletteId={paletteId} onChange={onPaletteChange} compact />
            <span className={`pp-sync-pill is-${syncTone}`}>
              <i />
              <span className="pp-sync-pill__text">{syncLabel(syncState, online, guestMode)}</span>
            </span>
            {showManualSave && <button type="button" className="pp-button is-ghost" disabled={syncState === 'saving'} onClick={() => void syncNow('reject', false)}>立即保存</button>}
            {permission === 'owner' && <button type="button" className="pp-button is-primary" onClick={() => { if (guestMode) { requireLogin('分享和导出策划'); return; } setShareVisible(true); }}>分享 / 二维码</button>}
            {onOpenProjects && permission === 'owner' && <button type="button" className="pp-button is-ghost" onClick={onOpenProjects}>切换项目</button>}
            {onNewPlan && permission === 'owner' && <button type="button" className="pp-button is-ghost" onClick={onNewPlan}>＋ 新建</button>}
            <PlanMarkdownImportActions
              markdown={exportMarkdown}
              sourceLabel={`视频策划《${project.title}》`}
              onBeforeImport={guestMode ? () => requireLogin('导出策划内容') : undefined}
            />
            <button type="button" className="pp-button is-ghost pp-immersive-enter" onClick={() => setImmersive(true)}>沉浸模式</button>
          </div>
        </header>
      )}

      {immersive && <button type="button" className="pp-immersive-exit" onClick={() => setImmersive(false)}>显示导航</button>}

      <div className="pp-workspace-body" ref={bodyRef}>
        {view === 'script' && (
          <VideoScriptView
            project={project} editable={editable}
            onEditProject={() => setProjectSettingsVisible(true)}
            onAddRole={() => setRoleModal({ visible: true, mode: 'add', role: null })}
            onEditRole={(role) => setRoleModal({ visible: true, mode: 'edit', role: { ...role } })}
            onAddScene={() => setSceneModal({ visible: true, mode: 'add', scene: null })}
            onEditScene={(scene) => setSceneModal({ visible: true, mode: 'edit', scene: { ...scene } })}
            onAddShot={(sceneId) => editable && setShotModal({ visible: true, mode: 'add', shot: newShot(projectRef.current, sceneId) })}
            onEditShot={(shot) => editable && setShotModal({ visible: true, mode: 'edit', shot: { ...shot, dialogue: shot.dialogue.map((d) => ({ ...d })), blocking: { ...shot.blocking, subjects: shot.blocking.subjects.map((s) => ({ ...s })) } } })}
            onPatchShot={patchShot} onMoveShot={moveShot}
          />
        )}
        {view === 'blocking' && <BlockingView project={project} onEditShot={editable ? (shot) => setShotModal({ visible: true, mode: 'edit', shot: { ...shot, dialogue: shot.dialogue.map((d) => ({ ...d })), blocking: { ...shot.blocking, subjects: shot.blocking.subjects.map((s) => ({ ...s })) } } }) : undefined} />}
        {view === 'field' && <VideoFieldView project={project} editable={editable} lightMode={fieldLight} onToggleLightMode={toggleFieldTheme} onPatchShot={patchShot} />}
      </div>

      {quota && permission === 'owner' && !guestMode && view === 'script' && (
        <div className={`pp-quota-note ${quota.member ? 'is-member' : 'is-free'}`}>
          <span>{getPlanQuotaWorkspaceText(quota)}</span>
          <button type="button" onClick={() => navigate('/profile?tab=membership')}>{quota.member ? '会员权益' : '升级会员'}</button>
        </div>
      )}

      <VideoShotEditorModal visible={shotModal.visible} mode={shotModal.mode} shot={shotModal.shot} project={project} onClose={() => setShotModal({ visible: false, mode: 'edit', shot: null })} onSubmit={submitShot} onDelete={editable ? deleteShot : undefined} />
      <VideoProjectSettingsModal visible={projectSettingsVisible} project={project} onClose={() => setProjectSettingsVisible(false)} onSubmit={saveProjectSettings} />
      <VideoRoleEditorModal visible={roleModal.visible} mode={roleModal.mode} role={roleModal.role} canDelete={project.roles.length > 1} onClose={() => setRoleModal({ visible: false, mode: 'edit', role: null })} onSubmit={submitRole} onDelete={deleteRole} />
      <VideoSceneEditorModal visible={sceneModal.visible} mode={sceneModal.mode} scene={sceneModal.scene} canDelete={project.scenes.length > 1} onClose={() => setSceneModal({ visible: false, mode: 'edit', scene: null })} onSubmit={submitScene} onDelete={deleteScene} />
      {permission === 'owner' && !guestMode && <VideoShareDialog visible={shareVisible} projectId={project.id} projectTitle={project.title} onClose={() => setShareVisible(false)} />}

      {conflict && (
        <div className="pp-modal-backdrop" role="presentation">
          <section className="pp-conflict-modal" role="dialog" aria-modal="true">
            <span className="pp-eyebrow">VERSION CONFLICT / 版本冲突</span><h2>其他共创者刚刚更新了视频策划</h2>
            <p>你的修改已安全保存在本机。服务器当前是版本 {conflict.revision}，可以选择自动合并或以你的版本覆盖。</p>
            <div className="pp-conflict-summary"><div><span>你的基础版本</span><strong>v{revision}</strong></div><div><span>服务器版本</span><strong>v{conflict.revision}</strong></div><div><span>本地镜头</span><strong>{project.shots.length}</strong></div><div><span>服务器镜头</span><strong>{conflict.project.shots.length}</strong></div></div>
            <div className="pp-conflict-actions"><button type="button" className="pp-button is-ghost" onClick={() => void discardLocal()}>放弃本地并载入最新</button><button type="button" className="pp-button" onClick={() => void acceptConflict('overwrite')}>用我的版本覆盖</button><button type="button" className="pp-button is-primary" onClick={() => void acceptConflict('merge')}>合并双方修改</button></div>
          </section>
        </div>
      )}
      {notice && <div className={`pp-toast is-${notice.type}`} role="status">{notice.text}</div>}
    </div>
  );
};

export default VideoPlanWorkspace;
