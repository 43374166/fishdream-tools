import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { photoPlanToMarkdown } from '@/common/planMarkdown';
import PlanMarkdownImportActions from '@/components/PlanMarkdownImportActions';
import { getAction } from './actionLibrary';
import {
  prepareReferenceImage,
} from './imageTools';
import {
  apiErrorText,
  deletePhotoPlanAssetApi,
  saveSharedPhotoPlan,
  updatePhotoPlanApi,
  uploadPhotoPlanAssetApi,
} from './api';
import {
  cacheProjectAssets,
  clearPendingMutation,
  getPendingMutation,
  putPendingMutation,
  putPlanSnapshot,
} from './offlineStore';
import { registerPlanServiceWorker } from './pwa';
import { normalizeProjectDoc, validateProjectDoc } from './schema';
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
import ScriptView from './views/ScriptView';
import StoryboardView from './views/StoryboardView';
import FieldView from './views/FieldView';
import ShotEditorModal from './components/ShotEditorModal';
import ShareDialog from './components/ShareDialog';
import PlanPalettePicker from './components/PlanPalettePicker';
import ProjectSettingsModal from './components/ProjectSettingsModal';
import RoleEditorModal from './components/RoleEditorModal';
import SceneEditorModal from './components/SceneEditorModal';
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
  onSyncSuccess?: (
    project: ProjectDoc,
    revision: number,
    updatedAt: string
  ) => void;
  onBack?: () => void;
  backLabel?: string;
  onOpenProjects?: () => void;
  onNewPlan?: () => void;
}

interface ShotModalState {
  visible: boolean;
  mode: 'add' | 'edit';
  shot: Shot | null;
}

interface NoticeState {
  type: 'success' | 'warning' | 'danger' | 'info';
  text: string;
}

const FIELD_THEME_KEY = 'fishdream.photoPlan.fieldLightMode';
const IMMERSIVE_KEY = 'fishdream.photoPlan.immersive';

function safeProject(doc: ProjectDoc): ProjectDoc {
  const checked = validateProjectDoc(doc);
  return checked.ok ? checked.data : normalizeProjectDoc(doc);
}

function newShotId(): string {
  return `sh_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function createNewShot(project: ProjectDoc, sceneId: string): Shot {
  const scene = project.scenes.find((item) => item.id === sceneId) || project.scenes[0];
  const role = project.roles[0];
  const action = getAction('look_back_shoulder') || getAction('stand_side_light')!;
  return {
    id: newShotId(),
    sceneId: scene?.id || '',
    roleId: role?.id || '',
    emotion: role?.emotionBeats?.[0] || '安静观察',
    shotSize: '中景',
    angle: '平视',
    focalLength: 50,
    pose: action.id,
    movement: '站',
    action: `${action.name}：${action.keyPoints}`,
    count: 2,
    note: '',
    doneCount: 0,
    checked: false,
  };
}

function syncLabel(state: SyncState, online: boolean, guestMode = false): string {
  if (guestMode) return '游客模式 · 本地已保存';
  if (!online) return '离线使用 · 本地已保存';
  switch (state) {
    case 'saving':
      return '正在同步…';
    case 'dirty':
      return '有本地修改待保存';
    case 'conflict':
      return '发现协作冲突';
    case 'error':
      return '同步失败，本地修改已保留';
    default:
      return '已同步';
  }
}

const PlanWorkspace: React.FC<Props> = ({
  initialProject,
  initialRevision,
  initialUpdatedAt = '',
  initialBaseProject,
  initialDirty = false,
  initialExpiresAt,
  permission,
  scope,
  guestMode = false,
  shareToken,
  nickname,
  initialShareStatus,
  quota,
  paletteId,
  onPaletteChange,
  onSyncSuccess,
  onBack,
  backLabel = '全部策划',
  onOpenProjects,
  onNewPlan,
}) => {
  const navigate = useNavigate();
  const { requireLogin } = useLoginGuard();
  const initialDoc = useMemo(() => safeProject(initialProject), [initialProject]);
  const initialBaseDoc = useMemo(
    () => safeProject(initialBaseProject || initialProject),
    [initialBaseProject, initialProject]
  );
  const [project, setProject] = useState<ProjectDoc>(initialDoc);
  const exportMarkdown = useMemo(
    () => photoPlanToMarkdown(project),
    [project]
  );
  const [baseProject, setBaseProject] = useState<ProjectDoc>(initialBaseDoc);
  const [revision, setRevision] = useState(initialRevision);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [view, setView] = useState<WorkspaceView>(
    permission === 'owner' ? 'script' : 'storyboard'
  );
  const [syncState, setSyncState] = useState<SyncState>(
    initialDirty ? (navigator.onLine ? 'dirty' : 'offline') : 'synced'
  );
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [shotModal, setShotModal] = useState<ShotModalState>({
    visible: false,
    mode: 'edit',
    shot: null,
  });
  const [projectSettingsVisible, setProjectSettingsVisible] = useState(false);
  const [roleModal, setRoleModal] = useState<{
    visible: boolean;
    mode: 'add' | 'edit';
    role: Role | null;
  }>({ visible: false, mode: 'edit', role: null });
  const [sceneModal, setSceneModal] = useState<{
    visible: boolean;
    mode: 'add' | 'edit';
    scene: Scene | null;
  }>({ visible: false, mode: 'edit', scene: null });
  const [immersive, setImmersive] = useState(() => {
    try {
      return localStorage.getItem(IMMERSIVE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [shareVisible, setShareVisible] = useState(false);
  const [uploadingReference, setUploadingReference] = useState(false);
  const [conflict, setConflict] = useState<ShareAccess | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [fieldLightMode, setFieldLightMode] = useState(() => {
    try {
      return localStorage.getItem(FIELD_THEME_KEY) === 'light';
    } catch {
      return false;
    }
  });
  const [cacheProgress, setCacheProgress] = useState('');

  const projectRef = useRef(project);
  const baseProjectRef = useRef(baseProject);
  const revisionRef = useRef(revision);
  const updatedAtRef = useRef(updatedAt);
  const permissionRef = useRef(permission);
  const nicknameRef = useRef(nickname || '共创访客');
  const savingRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const workspaceBodyRef = useRef<HTMLDivElement | null>(null);

  const editable = permission !== 'read';
  const canManageAssets = permission === 'owner' && !guestMode;

  const notify = useCallback(
    (type: NoticeState['type'], text: string, duration = 3200) => {
      setNotice({ type, text });
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setNotice(null), duration);
    },
    []
  );

  const saveSnapshot = useCallback(
    (
      nextProject: ProjectDoc,
      nextRevision: number,
      nextBase: ProjectDoc,
      dirty: boolean
    ) => {
      void putPlanSnapshot({
        scope,
        project: nextProject,
        permission: permissionRef.current,
        revision: nextRevision,
        baseProject: nextBase,
        nickname: nicknameRef.current,
        updatedAt: updatedAtRef.current,
        cachedAt: Date.now(),
        expiresAt: initialExpiresAt,
        dirty,
      });
      void cacheProjectAssets(nextProject).then((assets) => {
        if (Object.keys(nextProject.assets || {}).length > 0) {
          void assets;
        }
      });
    },
    [initialExpiresAt, scope]
  );

  const queueMutation = useCallback(
    (
      nextProject: ProjectDoc,
      baseRevision: number,
      baseDoc: ProjectDoc
    ) => {
      void putPendingMutation(
        {
          scope,
          project: nextProject,
          permission: permissionRef.current,
          revision: baseRevision,
          baseProject: baseDoc,
          nickname: nicknameRef.current,
          updatedAt: updatedAtRef.current,
          cachedAt: Date.now(),
          dirty: true,
        },
        nicknameRef.current
      );
    },
    [scope]
  );

  const syncNow = useCallback(
    async (
      strategy: 'reject' | 'merge' | 'overwrite' = 'reject',
      silent = false
    ): Promise<boolean> => {
      if (!editable || savingRef.current || guestMode) return false;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setOnline(false);
        setSyncState('offline');
        return false;
      }
      savingRef.current = true;
      setSyncState('saving');
      const projectToSave = projectRef.current;
      const baseDoc = baseProjectRef.current;
      const baseRevision = revisionRef.current;
      try {
        if (permissionRef.current === 'owner') {
          const response = await updatePhotoPlanApi(
            projectToSave.id,
            projectToSave,
            baseRevision
          );
          if (!response.data) {
            throw response.error || new Error('保存失败');
          }
          const saved = safeProject(response.data.project);
          projectRef.current = saved;
          baseProjectRef.current = saved;
          revisionRef.current = response.data.revision;
          updatedAtRef.current = response.data.updatedAt || '';
          setProject(saved);
          setBaseProject(saved);
          setRevision(response.data.revision);
          setUpdatedAt(response.data.updatedAt || '');
          await clearPendingMutation(scope);
          saveSnapshot(saved, response.data.revision, saved, false);
          setSyncState('synced');
          setOnline(true);
          onSyncSuccess?.(
            saved,
            response.data.revision,
            response.data.updatedAt || ''
          );
          if (!silent) notify('success', '拍摄策划已保存');
          return true;
        }

        if (!shareToken) throw new Error('缺少共创分享凭证');
        const envelope = await saveSharedPhotoPlan(shareToken, {
          project: projectToSave,
          baseRevision,
          baseProject: baseDoc,
          strategy,
          nickname: nicknameRef.current,
        });
        if (envelope.code === 200 && envelope.data) {
          const access = envelope.data;
          const saved = safeProject(access.project);
          projectRef.current = saved;
          baseProjectRef.current = saved;
          revisionRef.current = access.revision;
          updatedAtRef.current = access.updatedAt;
          setProject(saved);
          setBaseProject(saved);
          setRevision(access.revision);
          setUpdatedAt(access.updatedAt);
          await clearPendingMutation(scope);
          saveSnapshot(saved, access.revision, saved, false);
          setConflict(null);
          setSyncState('synced');
          setOnline(true);
          onSyncSuccess?.(saved, access.revision, access.updatedAt);
          if (!silent) notify('success', `共创修改已保存 · 版本 ${access.revision}`);
          return true;
        }
        if ((envelope.httpStatus === 409 || envelope.code === 409) && envelope.data) {
          setConflict(envelope.data);
          setSyncState('conflict');
          notify('warning', '其他人刚刚更新了策划，请选择合并或覆盖', 5000);
          return false;
        }
        if ([403, 404, 410].includes(envelope.code)) {
          setSyncState('error');
          notify('danger', envelope.msg || '分享链接已失效或无权修改', 6000);
          return false;
        }
        throw new Error(envelope.msg || '保存共创修改失败');
      } catch (error) {
        const message = apiErrorText(error, '保存失败，本地修改已安全保留');
        const status = (error as any)?.response?.status;
        const code = Number((error as any)?.response?.data?.code);
        if (permissionRef.current === 'owner' && (status === 409 || code === 409)) {
          setSyncState('error');
          notify('warning', '策划已在其他窗口更新，请刷新项目后再保存', 6000);
        } else {
          const browserOnline =
            typeof navigator === 'undefined' ? true : navigator.onLine;
          setOnline(browserOnline);
          setSyncState(browserOnline ? 'error' : 'offline');
          notify(
            browserOnline ? 'danger' : 'info',
            browserOnline
              ? `${message}。修改已保存在本机，可稍后重试`
              : '当前离线，修改已写入 IndexedDB，联网后自动同步',
            4200
          );
        }
        return false;
      } finally {
        savingRef.current = false;
      }
    },
    [editable, guestMode, notify, onSyncSuccess, saveSnapshot, scope, shareToken]
  );

  const scheduleSync = useCallback(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void syncNow('reject', true);
    }, 950);
  }, [syncNow]);

  const applyLocalUpdate = useCallback(
    (updater: (current: ProjectDoc) => ProjectDoc) => {
      if (!editable) return;
      const next = safeProject(updater(projectRef.current));
      projectRef.current = next;
      setProject(next);
      if (!guestMode) {
        queueMutation(
          next,
          revisionRef.current,
          baseProjectRef.current
        );
      }
      saveSnapshot(next, revisionRef.current, baseProjectRef.current, true);
      const browserOnline =
        typeof navigator === 'undefined' ? true : navigator.onLine;
      setOnline(browserOnline);
      if (guestMode) {
        setSyncState('synced');
        return;
      }
      setSyncState(browserOnline ? 'dirty' : 'offline');
      if (browserOnline) scheduleSync();
    },
    [editable, guestMode, queueMutation, saveSnapshot, scheduleSync]
  );

  const patchShot = useCallback(
    (shotId: string, patch: Partial<Shot>) => {
      applyLocalUpdate((current) => ({
        ...current,
        shots: current.shots.map((shot) => {
          if (shot.id !== shotId) return shot;
          const next = { ...shot, ...patch };
          next.count = Math.max(2, Math.min(5, Math.trunc(next.count || 2)));
          next.doneCount = Math.max(
            0,
            Math.min(next.count, Math.trunc(next.doneCount || 0))
          );
          return next;
        }),
      }));
    },
    [applyLocalUpdate]
  );

  const moveShot = useCallback(
    (shotId: string, targetSceneId: string, beforeShotId?: string) => {
      applyLocalUpdate((current) => {
        const moving = current.shots.find((shot) => shot.id === shotId);
        if (!moving) return current;
        const rest = current.shots.filter((shot) => shot.id !== shotId);
        const moved = { ...moving, sceneId: targetSceneId };
        if (beforeShotId) {
          const targetIndex = rest.findIndex((shot) => shot.id === beforeShotId);
          if (targetIndex >= 0) {
            rest.splice(targetIndex, 0, moved);
            return { ...current, shots: rest };
          }
        }
        const sceneIndex = current.scenes.findIndex(
          (scene) => scene.id === targetSceneId
        );
        const laterSceneIds = new Set(
          current.scenes.slice(sceneIndex + 1).map((scene) => scene.id)
        );
        const insertAt = rest.findIndex((shot) =>
          laterSceneIds.has(shot.sceneId)
        );
        if (insertAt >= 0) rest.splice(insertAt, 0, moved);
        else rest.push(moved);
        return { ...current, shots: rest };
      });
    },
    [applyLocalUpdate]
  );

  const openAddShot = useCallback(
    (sceneId?: string) => {
      if (!editable) return;
      const shot = createNewShot(
        projectRef.current,
        sceneId || projectRef.current.scenes[0]?.id
      );
      setShotModal({ visible: true, mode: 'add', shot });
    },
    [editable]
  );

  const openEditShot = useCallback(
    (shot: Shot) => {
      if (!editable) return;
      const fresh =
        projectRef.current.shots.find((item) => item.id === shot.id) || shot;
      setShotModal({ visible: true, mode: 'edit', shot: { ...fresh } });
    },
    [editable]
  );

  const submitShot = useCallback(
    (nextShot: Shot) => {
      applyLocalUpdate((current) => {
        const exists = current.shots.some((shot) => shot.id === nextShot.id);
        return {
          ...current,
          shots: exists
            ? current.shots.map((shot) =>
                shot.id === nextShot.id ? nextShot : shot
              )
            : [...current.shots, nextShot],
        };
      });
      setShotModal({ visible: false, mode: 'edit', shot: null });
      notify('info', '镜头修改已写入本地，正在同步');
    },
    [applyLocalUpdate, notify]
  );

  const deleteShot = useCallback(
    (shotId: string) => {
      applyLocalUpdate((current) => ({
        ...current,
        shots: current.shots.filter((shot) => shot.id !== shotId),
      }));
      setShotModal({ visible: false, mode: 'edit', shot: null });
      notify('info', '镜头已删除');
    },
    [applyLocalUpdate, notify]
  );

  const saveProjectSettings = useCallback(
    (nextProject: ProjectDoc) => {
      applyLocalUpdate(() => nextProject);
      setProjectSettingsVisible(false);
      notify('info', '项目主题与设定已更新，正在同步');
    },
    [applyLocalUpdate, notify]
  );

  const submitRole = useCallback(
    (role: Role) => {
      applyLocalUpdate((current) => {
        const exists = current.roles.some((item) => item.id === role.id);
        return {
          ...current,
          roles: exists
            ? current.roles.map((item) => (item.id === role.id ? role : item))
            : [...current.roles, role],
        };
      });
      setRoleModal({ visible: false, mode: 'edit', role: null });
      notify('info', '角色卡已更新，正在同步');
    },
    [applyLocalUpdate, notify]
  );

  const deleteRole = useCallback(
    (roleId: string) => {
      applyLocalUpdate((current) => {
        if (current.roles.length <= 1) return current;
        const roles = current.roles.filter((role) => role.id !== roleId);
        const fallbackRoleId = roles[0].id;
        return {
          ...current,
          roles,
          shots: current.shots.map((shot) =>
            shot.roleId === roleId ? { ...shot, roleId: fallbackRoleId } : shot
          ),
        };
      });
      setRoleModal({ visible: false, mode: 'edit', role: null });
      notify('info', '角色已删除，关联镜头已转给其他角色');
    },
    [applyLocalUpdate, notify]
  );

  const submitScene = useCallback(
    (scene: Scene) => {
      applyLocalUpdate((current) => {
        const exists = current.scenes.some((item) => item.id === scene.id);
        return {
          ...current,
          scenes: exists
            ? current.scenes.map((item) => (item.id === scene.id ? scene : item))
            : [...current.scenes, scene],
        };
      });
      setSceneModal({ visible: false, mode: 'edit', scene: null });
      notify('info', '场景已更新，正在同步');
    },
    [applyLocalUpdate, notify]
  );

  const deleteScene = useCallback(
    (sceneId: string) => {
      applyLocalUpdate((current) => {
        if (current.scenes.length <= 1) return current;
        const scenes = current.scenes.filter((scene) => scene.id !== sceneId);
        const fallbackSceneId = scenes[0].id;
        return {
          ...current,
          scenes,
          shots: current.shots.map((shot) =>
            shot.sceneId === sceneId ? { ...shot, sceneId: fallbackSceneId } : shot
          ),
        };
      });
      setSceneModal({ visible: false, mode: 'edit', scene: null });
      notify('info', '场景已删除，场景内镜头已移到其他场景');
    },
    [applyLocalUpdate, notify]
  );

  const uploadReference = useCallback(
    async (source: File): Promise<string | null> => {
      if (!canManageAssets) return null;
      setUploadingReference(true);
      try {
        const pending = await getPendingMutation(scope);
        if (pending) {
          const synced = await syncNow('reject', true);
          if (!synced) throw new Error('请先联网保存当前修改，再上传参考图');
        }
        const prepared = await prepareReferenceImage(source);
        const response = await uploadPhotoPlanAssetApi(
          projectRef.current.id,
          prepared.file,
          prepared.thumb
        );
        if (!response.data) {
          throw response.error || new Error('参考图上传失败');
        }
        const { asset, revision: nextRevision, updatedAt: nextUpdatedAt } =
          response.data;
        const next = normalizeProjectDoc({
          ...projectRef.current,
          assets: {
            ...projectRef.current.assets,
            [asset.id]: asset,
          },
        });
        projectRef.current = next;
        baseProjectRef.current = next;
        revisionRef.current = nextRevision;
        updatedAtRef.current = nextUpdatedAt;
        setProject(next);
        setBaseProject(next);
        setRevision(nextRevision);
        setUpdatedAt(nextUpdatedAt);
        await clearPendingMutation(scope);
        saveSnapshot(next, nextRevision, next, false);
        setSyncState('synced');
        onSyncSuccess?.(next, nextRevision, nextUpdatedAt);
        notify('success', '参考图已上传并写入离线缓存');
        return asset.id;
      } catch (error) {
        const message = apiErrorText(error, '参考图上传失败，请重试');
        notify('danger', message);
        throw new Error(message);
      } finally {
        setUploadingReference(false);
      }
    },
    [canManageAssets, notify, onSyncSuccess, saveSnapshot, scope, syncNow]
  );

  const deleteReferenceAsset = useCallback(
    async (assetId: string) => {
      if (!canManageAssets) return;
      try {
        const pending = await getPendingMutation(scope);
        if (pending) {
          const synced = await syncNow('reject', true);
          if (!synced) throw new Error('请先联网保存当前修改，再删除参考图');
        }
        const response = await deletePhotoPlanAssetApi(
          projectRef.current.id,
          assetId
        );
        if (!response.data) throw response.error || new Error('删除参考图失败');
        const nextAssets = { ...projectRef.current.assets };
        delete nextAssets[assetId];
        const next = normalizeProjectDoc({
          ...projectRef.current,
          assets: nextAssets,
          shots: projectRef.current.shots.map((shot) =>
            shot.referenceAssetId === assetId
              ? { ...shot, referenceAssetId: undefined }
              : shot
          ),
        });
        projectRef.current = next;
        baseProjectRef.current = next;
        revisionRef.current = response.data.revision;
        updatedAtRef.current = response.data.updatedAt;
        setProject(next);
        setBaseProject(next);
        setRevision(response.data.revision);
        setUpdatedAt(response.data.updatedAt);
        await clearPendingMutation(scope);
        saveSnapshot(next, response.data.revision, next, false);
        setSyncState('synced');
        onSyncSuccess?.(next, response.data.revision, response.data.updatedAt);
        notify('success', '参考图已从项目存储中移除');
      } catch (error) {
        notify('danger', apiErrorText(error, '删除参考图失败'));
      }
    },
    [canManageAssets, notify, onSyncSuccess, saveSnapshot, scope, syncNow]
  );

  const acceptConflict = useCallback(
    async (strategy: 'merge' | 'overwrite') => {
      if (savingRef.current) return;
      setConflict(null);
      await syncNow(strategy, false);
    },
    [syncNow]
  );

  const discardLocalAndReload = useCallback(async () => {
    if (!conflict) return;
    const serverDoc = safeProject(conflict.project);
    projectRef.current = serverDoc;
    baseProjectRef.current = serverDoc;
    revisionRef.current = conflict.revision;
    updatedAtRef.current = conflict.updatedAt;
    setProject(serverDoc);
    setBaseProject(serverDoc);
    setRevision(conflict.revision);
    setUpdatedAt(conflict.updatedAt);
    setConflict(null);
    await clearPendingMutation(scope);
    saveSnapshot(serverDoc, conflict.revision, serverDoc, false);
    setSyncState('synced');
    notify('info', '已放弃本地修改并载入最新版本');
  }, [conflict, notify, saveSnapshot, scope]);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    baseProjectRef.current = baseProject;
    revisionRef.current = revision;
    updatedAtRef.current = updatedAt;
  }, [baseProject, revision, updatedAt]);

  useEffect(() => {
    permissionRef.current = permission;
    nicknameRef.current = nickname || '共创访客';
  }, [permission, nickname]);

  useEffect(() => {
    void registerPlanServiceWorker();
    saveSnapshot(initialDoc, initialRevision, initialBaseDoc, initialDirty);
    void cacheProjectAssets(initialDoc, (done, total) => {
      if (total > 0) setCacheProgress(`${done}/${total}`);
    }).finally(() => setCacheProgress(''));
    if (initialDirty && !guestMode) {
      void syncNow('reject', true);
    }
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
    // 项目切换由父组件通过 key 重新挂载。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      if (permissionRef.current !== 'read' && !guestMode) {
        setSyncState((state) =>
          state === 'offline' || state === 'error' ? 'dirty' : state
        );
        void syncNow('reject', true);
      }
    };
    const handleOffline = () => {
      setOnline(false);
      if (permissionRef.current !== 'read') setSyncState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [guestMode, syncNow]);

  useEffect(() => {
    document.body.classList.toggle('pp-immersive-active', immersive);
    try {
      localStorage.setItem(IMMERSIVE_KEY, immersive ? '1' : '0');
    } catch {
      // noop
    }
    return () => {
      document.body.classList.remove('pp-immersive-active');
    };
  }, [immersive]);

  useEffect(() => {
    const body = workspaceBodyRef.current;
    if (!body) return;
    const previous = body.style.scrollBehavior;
    body.style.scrollBehavior = 'auto';
    body.scrollTop = 0;
    body.style.scrollBehavior = previous;
  }, [view]);

  const toggleFieldLight = () => {
    setFieldLightMode((value) => {
      const next = !value;
      try {
        localStorage.setItem(FIELD_THEME_KEY, next ? 'light' : 'dark');
      } catch {
        // noop
      }
      return next;
    });
  };

  const sceneCountForField = project.shots.length;
  const roleNames = project.roles.map((role) => role.name).join(' · ');
  const sceneNames = project.scenes.map((scene) => scene.name).join(' · ');
  const syncTone =
    !online || syncState === 'offline'
      ? 'offline'
      : syncState === 'saving'
        ? 'saving'
        : syncState === 'conflict' || syncState === 'error'
          ? 'error'
          : syncState === 'dirty'
            ? 'dirty'
            : 'synced';
  const showManualSave =
    editable && !guestMode && syncTone !== 'synced' && syncTone !== 'saving';

  return (
    <div className={`pp-workspace pp-permission-${permission}`}>
      {!immersive && (
        <header className="pp-workbar">
        <div className="pp-workbar__brand">
          {onBack && (
            <button type="button" className="pp-back-button" onClick={onBack}>
              ← {backLabel}
            </button>
          )}
          <div className="pp-brand-lockup">
            <span className="pp-brand-mark">FS</span>
            <div>
              <div className="pp-workbar__title-line">
                <h1>{project.title}</h1>
                {permission === 'read' && <span className="pp-mode-badge is-read">只读分享</span>}
                {permission === 'collaborate' && (
                  <span className="pp-mode-badge is-collab">
                    共创模式{nickname ? ` · ${nickname}` : ''}
                  </span>
                )}
                {permission === 'owner' && <span className="pp-mode-badge">策划工作台</span>}
              </div>
              <p title={`${roleNames} / ${sceneNames}`}>
                角色：{roleNames || '—'} <i>／</i> 场景：{sceneNames || '—'}
              </p>
            </div>
          </div>
        </div>

        <nav className="pp-view-tabs" aria-label="策划视图">
          {([
            ['script', '剧本视图', '01'],
            ['storyboard', '故事板视图', '02'],
            ['field', '现场视图', '03'],
          ] as Array<[WorkspaceView, string, string]>).map(([key, label, index]) => (
            <button
              key={key}
              type="button"
              className={view === key ? 'is-active' : ''}
              onClick={() => setView(key)}
            >
              <span>{index}</span>
              {label}
            </button>
          ))}
        </nav>

        <div className="pp-workbar__actions">
          <PlanPalettePicker
            paletteId={paletteId}
            onChange={onPaletteChange}
            compact
          />
          <span className={`pp-sync-pill is-${syncTone}`} title={updatedAt ? `最近更新：${updatedAt}` : ''}>
            <i />
            <span className="pp-sync-pill__text">
              {syncLabel(syncState, online, guestMode)}
              {cacheProgress && <small> · 参考图 {cacheProgress}</small>}
            </span>
          </span>
          {showManualSave && (
            <button
              type="button"
              className="pp-button is-ghost"
              disabled={syncState === 'saving'}
              onClick={() => void syncNow('reject', false)}
            >
              立即保存
            </button>
          )}
          {permission === 'owner' && (
            <button
              type="button"
              className="pp-button is-primary"
              onClick={() => {
                if (guestMode) {
                  requireLogin('分享和导出策划');
                  return;
                }
                setShareVisible(true);
              }}
            >
              分享 / 二维码
            </button>
          )}
          {onOpenProjects && permission === 'owner' && (
            <button type="button" className="pp-button is-ghost" onClick={onOpenProjects}>
              切换项目
            </button>
          )}
          {onNewPlan && permission === 'owner' && (
            <button type="button" className="pp-button is-ghost" onClick={onNewPlan}>
              ＋ 新建
            </button>
          )}
          <PlanMarkdownImportActions
            markdown={exportMarkdown}
            sourceLabel={`拍照策划《${project.title}》`}
            onBeforeImport={
              guestMode
                ? () => requireLogin('导出策划内容')
                : undefined
            }
          />
          <button
            type="button"
            className="pp-button is-ghost pp-immersive-enter"
            onClick={() => setImmersive(true)}
            title="隐藏顶部导航与工作栏"
          >
            沉浸模式
          </button>
        </div>
        </header>
      )}

      {immersive && (
        <button
          type="button"
          className="pp-immersive-exit"
          onClick={() => setImmersive(false)}
          aria-label="显示顶部导航"
        >
          显示导航
        </button>
      )}

      <div className="pp-workspace-body" ref={workspaceBodyRef}>
        {view === 'script' && (
          <ScriptView
            project={project}
            editable={editable}
            permission={permission}
            onEditProject={() => setProjectSettingsVisible(true)}
            onAddRole={() =>
              setRoleModal({ visible: true, mode: 'add', role: null })
            }
            onEditRole={(role) =>
              setRoleModal({
                visible: true,
                mode: 'edit',
                role: { ...role },
              })
            }
            onAddScene={() =>
              setSceneModal({ visible: true, mode: 'add', scene: null })
            }
            onEditScene={(scene) =>
              setSceneModal({
                visible: true,
                mode: 'edit',
                scene: { ...scene },
              })
            }
            onAddShot={openAddShot}
            onEditShot={openEditShot}
            onPatchShot={patchShot}
            onMoveShot={moveShot}
          />
        )}
        {view === 'storyboard' && (
          <StoryboardView
            project={project}
            onEditShot={editable ? openEditShot : undefined}
            narrative={permission !== 'owner'}
          />
        )}
        {view === 'field' && (
          <FieldView
            project={project}
            editable={editable}
            lightMode={fieldLightMode}
            onToggleLightMode={toggleFieldLight}
            onPatchShot={patchShot}
          />
        )}
      </div>

      {quota && permission === 'owner' && view === 'script' && (
        <div
          className={`pp-quota-note ${
            quota.member ? 'is-member' : 'is-free'
          }`}
        >
          <span>
            {getPlanQuotaWorkspaceText(quota)}
          </span>
          <button
            type="button"
            onClick={() => navigate('/profile?tab=membership')}
          >
            {quota.member ? '会员权益' : '升级会员'}
          </button>
        </div>
      )}

      <ShotEditorModal
        visible={shotModal.visible}
        mode={shotModal.mode}
        shot={shotModal.shot}
        project={project}
        canManageAssets={canManageAssets}
        uploadingReference={uploadingReference}
        onClose={() => setShotModal({ visible: false, mode: 'edit', shot: null })}
        onSubmit={submitShot}
        onDelete={permission === 'owner' || permission === 'collaborate' ? deleteShot : undefined}
        onUploadReference={canManageAssets ? uploadReference : undefined}
        onDeleteReference={canManageAssets ? deleteReferenceAsset : undefined}
      />

      <ProjectSettingsModal
        visible={projectSettingsVisible}
        project={project}
        onClose={() => setProjectSettingsVisible(false)}
        onSubmit={saveProjectSettings}
      />

      <RoleEditorModal
        visible={roleModal.visible}
        mode={roleModal.mode}
        role={roleModal.role}
        canDelete={project.roles.length > 1}
        onClose={() => setRoleModal({ visible: false, mode: 'edit', role: null })}
        onSubmit={submitRole}
        onDelete={deleteRole}
      />

      <SceneEditorModal
        visible={sceneModal.visible}
        mode={sceneModal.mode}
        scene={sceneModal.scene}
        canDelete={project.scenes.length > 1}
        onClose={() => setSceneModal({ visible: false, mode: 'edit', scene: null })}
        onSubmit={submitScene}
        onDelete={deleteScene}
      />

      {permission === 'owner' && !guestMode && (
        <ShareDialog
          visible={shareVisible}
          projectId={project.id}
          projectTitle={project.title}
          initialAllowOriginal={initialShareStatus?.allowReadOriginal}
          onClose={() => setShareVisible(false)}
        />
      )}

      {conflict && (
        <div className="pp-modal-backdrop" role="presentation">
          <section className="pp-conflict-modal" role="dialog" aria-modal="true" aria-labelledby="pp-conflict-title">
            <span className="pp-eyebrow">VERSION CONFLICT / 版本冲突</span>
            <h2 id="pp-conflict-title">其他共创者刚刚更新了策划</h2>
            <p>
              你的修改已安全保存在本机。服务器当前是版本 {conflict.revision}。
              可以自动合并双方未重叠的修改，或用你的版本覆盖服务器版本。
            </p>
            <div className="pp-conflict-summary">
              <div><span>你的基础版本</span><strong>v{revision}</strong></div>
              <div><span>服务器当前版本</span><strong>v{conflict.revision}</strong></div>
              <div><span>本地镜头数</span><strong>{project.shots.length}</strong></div>
              <div><span>服务器镜头数</span><strong>{conflict.project.shots.length}</strong></div>
            </div>
            <div className="pp-conflict-actions">
              <button type="button" className="pp-button is-ghost" onClick={() => void discardLocalAndReload()}>
                放弃本地并载入最新
              </button>
              <button type="button" className="pp-button" onClick={() => void acceptConflict('overwrite')}>
                用我的版本覆盖
              </button>
              <button type="button" className="pp-button is-primary" onClick={() => void acceptConflict('merge')}>
                合并双方修改
              </button>
            </div>
          </section>
        </div>
      )}

      {notice && (
        <div className={`pp-toast is-${notice.type}`} role="status">
          {notice.text}
        </div>
      )}
      {permission === 'read' && (
        <span className="pp-readonly-corner" aria-hidden="true">
          READ ONLY · {sceneCountForField} SHOTS
        </span>
      )}
    </div>
  );
};

export default PlanWorkspace;
