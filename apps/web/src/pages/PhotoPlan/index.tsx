import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  apiErrorText,
  createPhotoPlanApi,
  deletePhotoPlanApi,
  generatePhotoPlanApi,
  getPhotoPlanApi,
  listPhotoPlansApi,
} from './api';
import { createLocalTemplate } from './template';
import {
  ANGLE_PRESETS,
  FOCAL_LENGTHS,
  MAX_FOCAL_LENGTH,
  MIN_FOCAL_LENGTH,
  validateProjectDoc,
} from './schema';
import {
  GENDER_OPTIONS,
  PHOTO_POSTURE_PRESETS,
  TIME_PERIOD_PRESETS,
  WEATHER_PRESETS,
  expandPhotoPostureActions,
  getCurrentSeason,
  resizeCharacters,
} from '@/common/planConditions';
import {
  getPlanSnapshot,
  ownerScope,
} from './offlineStore';
import { registerPlanServiceWorker } from './pwa';
import { usePhotoPlanTheme } from './usePhotoPlanTheme';
import PlanPalettePicker from './components/PlanPalettePicker';
import PlanSelect from './components/PlanSelect';
import PlanWorkspace from './PlanWorkspace';
import {
  PlanQuotaEntitlementCard,
  getPlanQuotaChipText,
} from '@/components/MembershipEntitlement';
import { useLoginGuard } from '@/hooks/useLoginGuard';
import type {
  GenerateInput,
  ProjectDoc,
  ProjectSummary,
  Quota,
  ShareStatus,
} from './types';
import './photo-plan.scss';

const LAST_PROJECT_KEY = 'fishdream.photoPlan.lastProjectId';
const THEME_PRESETS = ['电影感纪实', '日系清新', '复古胶片', '暗调情绪', '国风叙事'];
const DURATION_PRESETS = ['1 小时', '2 小时', '3 小时', '半天'];

interface CurrentWorkspace {
  key: string;
  project: ProjectDoc;
  baseProject: ProjectDoc;
  revision: number;
  updatedAt: string;
  dirty: boolean;
  shareStatus?: ShareStatus;
}

function createInitialForm(): GenerateInput {
  return {
    topic: '',
    story: '',
    season: getCurrentSeason(),
    weather: '晴朗',
    timePeriod: '午后',
    characters: resizeCharacters([], 1, '女'),
    peopleCount: 1,
    duration: '2 小时',
    scenePreference: '',
    mood: '',
    theme: '电影感纪实',
    wardrobe: '',
    props: '',
    actions: [],
    angles: ['远景', '中景', '近景', '特写'],
    focalLengths: [],
  };
}

function readLastProjectId(): string {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY) || '';
  } catch {
    return '';
  }
}

function writeLastProjectId(id: string) {
  try {
    localStorage.setItem(LAST_PROJECT_KEY, id);
  } catch {
    // noop
  }
}

function guestPlanScope(id: string): string {
  return `guest:${id}`;
}

function formatDate(value: string): string {
  if (!value) return '刚刚更新';
  const normalized = value.replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const PhotoPlanPage: React.FC = () => {
  const navigate = useNavigate();
  const { authed, requireLogin } = useLoginGuard();
  const { paletteId, setPaletteId } = usePhotoPlanTheme();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [form, setForm] = useState<GenerateInput>(createInitialForm);
  const [generating, setGenerating] = useState(false);
  const [generatingTemplate, setGeneratingTemplate] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [current, setCurrent] = useState<CurrentWorkspace | null>(null);
  const [openingId, setOpeningId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [lastSnapshotAvailable, setLastSnapshotAvailable] = useState(false);
  const [customActionInput, setCustomActionInput] = useState('');
  const [customAngleInput, setCustomAngleInput] = useState('');
  const [customFocalInput, setCustomFocalInput] = useState('');

  const refreshList = useCallback(async () => {
    if (!authed) {
      setProjects([]);
      setQuota(null);
      setLoadingList(false);
      return;
    }
    try {
      const response = await listPhotoPlansApi();
      if (response.data) {
        setProjects(response.data.projects || []);
        setQuota(response.data.quota || null);
      }
    } catch {
      // 网络不可用时保留已有列表，离线项目仍可从 IndexedDB 打开。
    } finally {
      setLoadingList(false);
    }
  }, [authed]);

  useEffect(() => {
    void registerPlanServiceWorker();
    void refreshList();
    const lastId = readLastProjectId();
    if (lastId) {
      const scope = authed ? ownerScope(lastId) : guestPlanScope(lastId);
      void getPlanSnapshot(scope).then((snapshot) => {
        setLastSnapshotAvailable(Boolean(snapshot));
      });
    }
  }, [authed, refreshList]);

  const openSnapshot = useCallback(
    async (
      id: string,
      shareStatus?: ShareStatus,
      notice?: string
    ): Promise<boolean> => {
      const scope = authed ? ownerScope(id) : guestPlanScope(id);
      const snapshot = await getPlanSnapshot(scope);
      if (!snapshot) return false;
      const checked = validateProjectDoc(snapshot.project);
      if (!checked.ok) return false;
      const baseChecked = validateProjectDoc(snapshot.baseProject);
      setCurrent({
        key: `${id}:${Date.now()}`,
        project: checked.data,
        baseProject: baseChecked.ok ? baseChecked.data : checked.data,
        revision: snapshot.revision,
        updatedAt: snapshot.updatedAt,
        dirty: snapshot.dirty,
        shareStatus,
      });
      writeLastProjectId(id);
      setError('');
      setWarning(notice || '');
      return true;
    },
    [authed]
  );

  const openProject = useCallback(
    async (summary: ProjectSummary) => {
      setOpeningId(summary.id);
      setError('');
      setWarning('');
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const restored = await openSnapshot(
            summary.id,
            summary.share,
            '当前离线，已从 IndexedDB 打开最近缓存的策划'
          );
          if (!restored) {
            setError('该策划尚未缓存到本机，联网后才能首次打开');
          }
          return;
        }
        const response = await getPhotoPlanApi(summary.id);
        if (!response.data) throw response.error || new Error('加载策划失败');
        const checked = validateProjectDoc(response.data.project);
        if (!checked.ok) throw new Error(checked.message);
        setCurrent({
          key: `${summary.id}:${Date.now()}`,
          project: checked.data,
          baseProject: checked.data,
          revision: response.data.revision,
          updatedAt: response.data.updatedAt,
          dirty: false,
          shareStatus: response.data.share,
        });
        writeLastProjectId(summary.id);
      } catch (err) {
        const restored = await openSnapshot(
          summary.id,
          summary.share,
          '服务暂时不可用，已打开本机缓存版本'
        );
        if (!restored) {
          setError(apiErrorText(err, '打开策划失败，请稍后重试'));
        }
      } finally {
        setOpeningId('');
      }
    },
    [openSnapshot]
  );

  const openLastCached = async () => {
    const lastId = readLastProjectId();
    if (!lastId) return;
    const summary = projects.find((item) => item.id === lastId);
    setOpeningId(lastId);
    const ok = await openSnapshot(lastId, summary?.share);
    if (!ok) setError('最近缓存已失效，请联网重新打开策划');
    setOpeningId('');
  };

  const handleGenerate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!requireLogin('使用 AI 生成拍摄策划')) return;
    const topic = String(form.topic || '').trim();
    if (topic.length < 2) {
      setError('请输入至少 2 个字的拍摄主题，例如「JK 校园」');
      return;
    }
    setGenerating(true);
    setError('');
    setWarning('');
    try {
      const payload = buildFormPayload();
      const response = await generatePhotoPlanApi(payload);
      if (!response.data) {
        throw response.error || new Error('生成拍摄策划失败');
      }
      let project: ProjectDoc;
      const checked = validateProjectDoc(response.data.project);
      if (checked.ok) {
        project = checked.data;
      } else {
        // 前端 zod 二次校验失败：提示用户并降级为本地模板，再保存到后端。
        const local = createLocalTemplate(payload);
        const created = await createPhotoPlanApi(local);
        if (!created.data) throw created.error || new Error('模板策划保存失败');
        const localChecked = validateProjectDoc(created.data.project);
        if (!localChecked.ok) {
          throw new Error(`模板策划仍未通过校验：${localChecked.message}`);
        }
        project = localChecked.data;
        setWarning('AI 返回结构未通过前端校验，已自动降级为本地模板并保存');
        setCurrent({
          key: `${project.id}:${Date.now()}`,
          project,
          baseProject: project,
          revision: created.data.revision,
          updatedAt: created.data.updatedAt,
          dirty: false,
          shareStatus: created.data.share,
        });
        writeLastProjectId(project.id);
        setGenerating(false);
        void refreshList();
        return;
      }
      setCurrent({
        key: `${project.id}:${Date.now()}`,
        project,
        baseProject: project,
        revision: response.data.revision,
        updatedAt: response.data.updatedAt,
        dirty: false,
      });
      if (response.data.quota) setQuota(response.data.quota);
      if (response.data.fallback) {
        setWarning(
          response.data.warning ||
            '本次使用本地结构化模板生成，可在配置 AI 服务后重新生成'
        );
      }
      writeLastProjectId(project.id);
      void refreshList();
    } catch (err) {
      setError(apiErrorText(err, '生成拍摄策划失败，请稍后重试'));
    } finally {
      setGenerating(false);
    }
  };

  const handleTemplateGenerate = async () => {
    const topic = String(form.topic || '').trim();
    if (topic.length < 2) {
      setError('请先填写至少 2 个字的拍摄主题');
      return;
    }
    setGeneratingTemplate(true);
    setError('');
    setWarning('');
    try {
      const local = createLocalTemplate(buildFormPayload());
      if (!authed) {
        const checked = validateProjectDoc(local);
        if (!checked.ok) throw new Error(checked.message);
        setCurrent({
          key: `guest:${checked.data.id}:${Date.now()}`,
          project: checked.data,
          baseProject: checked.data,
          revision: 1,
          updatedAt: '',
          dirty: false,
        });
        writeLastProjectId(checked.data.id);
        setLastSnapshotAvailable(true);
        return;
      }
      const created = await createPhotoPlanApi(local);
      if (!created.data) throw created.error || new Error('模板策划保存失败');
      const checked = validateProjectDoc(created.data.project);
      if (!checked.ok) throw new Error(checked.message);
      setCurrent({
        key: `${checked.data.id}:${Date.now()}`,
        project: checked.data,
        baseProject: checked.data,
        revision: created.data.revision,
        updatedAt: created.data.updatedAt,
        dirty: false,
        shareStatus: created.data.share,
      });
      writeLastProjectId(checked.data.id);
      void refreshList();
    } catch (err) {
      setError(apiErrorText(err, '本地模板保存失败，请确认网络连接后重试'));
    } finally {
      setGeneratingTemplate(false);
    }
  };

  const handleDelete = async (summary: ProjectSummary) => {
    if (deleteTarget !== summary.id) {
      setDeleteTarget(summary.id);
      return;
    }
    setDeleting(true);
    setError('');
    try {
      const response = await deletePhotoPlanApi(summary.id);
      if (response.error) throw response.error;
      setProjects((items) => items.filter((item) => item.id !== summary.id));
      setDeleteTarget('');
      if (readLastProjectId() === summary.id) {
        try {
          localStorage.removeItem(LAST_PROJECT_KEY);
        } catch {
          // noop
        }
      }
    } catch (err) {
      setError(apiErrorText(err, '删除策划失败，请稍后重试'));
    } finally {
      setDeleting(false);
    }
  };

  const goHome = useCallback(() => {
    setCurrent(null);
    setError('');
    setWarning('');
    void refreshList();
  }, [refreshList]);

  const openMembership = () => {
    if (!requireLogin('查看会员权益')) return;
    navigate('/profile?tab=membership');
  };

  const patchForm = <K extends keyof GenerateInput>(
    key: K,
    value: GenerateInput[K]
  ) => {
    setForm((currentForm) => ({ ...currentForm, [key]: value }));
  };

  const currentSeason = getCurrentSeason();
  const characterRows = resizeCharacters(
    form.characters,
    form.peopleCount || 1,
    '女'
  );
  const buildFormPayload = (): GenerateInput => ({
    ...form,
    topic: String(form.topic || '').trim(),
    story: String(form.story || '').trim(),
    season: getCurrentSeason(),
    characters: resizeCharacters(form.characters, form.peopleCount || 1, '女'),
    actions: expandPhotoPostureActions(form.actions),
  });
  const updatePeopleCount = (count: number) => {
    setForm((currentForm) => ({
      ...currentForm,
      peopleCount: count,
      characters: resizeCharacters(currentForm.characters, count, '女'),
    }));
  };
  const updateCharacter = (
    index: number,
    key: 'name' | 'gender',
    value: string
  ) => {
    setForm((currentForm) => {
      const next = resizeCharacters(
        currentForm.characters,
        currentForm.peopleCount || 1,
        '女'
      );
      next[index] = { ...next[index], [key]: value };
      return { ...currentForm, characters: next };
    });
  };

  const selectedActions = form.actions || [];
  const selectedAngles = form.angles || [];
  const selectedFocals = form.focalLengths || [];
  const customActions = selectedActions.filter(
    (value) => !(PHOTO_POSTURE_PRESETS as readonly string[]).includes(value)
  );
  const customAngles = selectedAngles.filter(
    (value) => !ANGLE_PRESETS.some((preset) => preset.value === value)
  );
  const customFocals = selectedFocals.filter(
    (value) => !(FOCAL_LENGTHS as readonly number[]).includes(value)
  );

  const toggleActionPreference = (value: string) => {
    const exists = selectedActions.includes(value);
    if (!exists && selectedActions.length >= 8) {
      setError('动作偏好最多选择 8 项');
      return;
    }
    setError('');
    patchForm(
      'actions',
      exists
        ? selectedActions.filter((item) => item !== value)
        : [...selectedActions, value]
    );
  };

  const toggleAnglePreference = (value: string) => {
    const exists = selectedAngles.includes(value);
    if (!exists && selectedAngles.length >= 8) {
      setError('拍摄角度偏好最多选择 8 项');
      return;
    }
    setError('');
    patchForm(
      'angles',
      exists
        ? selectedAngles.filter((item) => item !== value)
        : [...selectedAngles, value]
    );
  };

  const addCustomPreference = (kind: 'actions' | 'angles') => {
    const raw =
      kind === 'actions' ? customActionInput.trim() : customAngleInput.trim();
    if (!raw) return;
    if (
      kind === 'actions' &&
      (PHOTO_POSTURE_PRESETS as readonly string[]).includes(raw)
    ) {
      toggleActionPreference(raw);
      setCustomActionInput('');
      return;
    }
    if (kind === 'angles' && ANGLE_PRESETS.some((preset) => preset.value === raw)) {
      toggleAnglePreference(raw);
      setCustomAngleInput('');
      return;
    }
    const current = kind === 'actions' ? selectedActions : selectedAngles;
    if (current.includes(raw)) {
      if (kind === 'actions') setCustomActionInput('');
      else setCustomAngleInput('');
      return;
    }
    if (current.length >= 8) {
      setError(
        kind === 'actions'
          ? '动作偏好最多选择 8 项'
          : '拍摄角度偏好最多选择 8 项'
      );
      return;
    }
    setError('');
    if (kind === 'actions') {
      patchForm('actions', [...selectedActions, raw]);
      setCustomActionInput('');
    } else {
      patchForm('angles', [...selectedAngles, raw]);
      setCustomAngleInput('');
    }
  };

  const toggleFocalPreference = (value: number) => {
    const exists = selectedFocals.includes(value);
    if (!exists && selectedFocals.length >= 8) {
      setError('可用焦段最多选择 8 项');
      return;
    }
    setError('');
    patchForm(
      'focalLengths',
      exists
        ? selectedFocals.filter((item) => item !== value)
        : [...selectedFocals, value]
    );
  };

  const addCustomFocal = () => {
    const value = Number(customFocalInput);
    if (
      !Number.isInteger(value) ||
      value < MIN_FOCAL_LENGTH ||
      value > MAX_FOCAL_LENGTH
    ) {
      setError(
        `请输入 ${MIN_FOCAL_LENGTH}-${MAX_FOCAL_LENGTH}mm 之间的镜头焦段`
      );
      return;
    }
    if (selectedFocals.includes(value)) {
      setCustomFocalInput('');
      return;
    }
    if (selectedFocals.length >= 8) {
      setError('可用焦段最多选择 8 项');
      return;
    }
    setError('');
    patchForm('focalLengths', [...selectedFocals, value]);
    setCustomFocalInput('');
  };

  const quotaLabel = getPlanQuotaChipText(quota);

  if (current) {
    return (
      <div className="pp-page pp-page--workspace">
        {warning && (
          <div className="pp-workspace-banner" role="status">
            <span>{warning}</span>
            <button type="button" onClick={() => setWarning('')}>知道了</button>
          </div>
        )}
        <PlanWorkspace
          key={current.key}
          initialProject={current.project}
          initialBaseProject={current.baseProject}
          initialRevision={current.revision}
          initialUpdatedAt={current.updatedAt}
          initialDirty={current.dirty}
          permission="owner"
          scope={
            authed
              ? ownerScope(current.project.id)
              : guestPlanScope(current.project.id)
          }
          guestMode={!authed}
          initialShareStatus={current.shareStatus}
          quota={quota || undefined}
          paletteId={paletteId}
          onPaletteChange={setPaletteId}
          onBack={goHome}
          onOpenProjects={goHome}
          onNewPlan={() => {
            setCurrent(null);
            setForm(createInitialForm());
            setCustomActionInput('');
            setCustomAngleInput('');
            goHome();
          }}
          onSyncSuccess={(project, revision, updatedAt) => {
            setCurrent((value) =>
              value
                ? {
                    ...value,
                    project,
                    baseProject: project,
                    revision,
                    updatedAt,
                    dirty: false,
                  }
                : value
            );
            setProjects((items) =>
              items.map((item) =>
                item.id === project.id
                  ? {
                      ...item,
                      title: project.title,
                      revision,
                      updatedAt,
                      shotCount: project.shots.length,
                      plannedCount: project.shots.reduce(
                        (sum, shot) => sum + shot.count,
                        0
                      ),
                      doneCount: project.shots.reduce(
                        (sum, shot) => sum + shot.doneCount,
                        0
                      ),
                    }
                  : item
              )
            );
          }}
        />
      </div>
    );
  }

  return (
    <div className="pp-page pp-home-page">
      <header className="pp-home-nav">
        <div className="pp-home-brand">
          <span className="pp-brand-mark">FS</span>
          <div>
            <strong>FRAME STORY</strong>
            <span>拍照策划</span>
          </div>
        </div>
        <div className="pp-home-nav__right">
          <span className="pp-quota-chip">
            {authed ? quotaLabel : '游客模式 · 本地可用'}
          </span>
          <PlanPalettePicker
            paletteId={paletteId}
            onChange={setPaletteId}
            compact
          />
          <button
            type="button"
            className="pp-button is-ghost"
            onClick={openMembership}
          >
            会员权益
          </button>
        </div>
      </header>

      <main className="pp-home-main">
        <section className="pp-home-hero">
          <div className="pp-home-intro">
            <span className="pp-eyebrow">CHARACTER-DRIVEN SHOOTING SCRIPT</span>
            <h1>
              把一句主题，
              <br />
              拆成一场<em>可以拍</em>的故事。
            </h1>
            <p>
              从角色情绪和故事节拍出发，先生成故事骨架，再拆解景别、拍摄角度、
              焦段、动作与张数。带上三种视图去现场，断网也能继续拍。
            </p>
            <ol className="pp-home-flow">
              <li><span>01</span><strong>输入主题</strong><small>季节、天气、角色与时间段</small></li>
              <li><span>02</span><strong>故事骨架</strong><small>角色卡与场景节拍</small></li>
              <li><span>03</span><strong>镜头拆解</strong><small>动作、角度、景别与焦段</small></li>
              <li><span>04</span><strong>现场执行</strong><small>二维码分享与离线计数</small></li>
            </ol>
            <div className="pp-home-visual" aria-hidden="true">
              <div className="pp-home-frame pp-home-frame--one"><span>35mm · 全景</span></div>
              <div className="pp-home-frame pp-home-frame--two"><span>50mm · 中景</span></div>
              <div className="pp-home-frame pp-home-frame--three"><span>85mm · 近景</span></div>
            </div>
          </div>

          <form className="pp-generator-card" onSubmit={(event) => void handleGenerate(event)}>
            <div className="pp-generator-head">
              <div>
                <span className="pp-eyebrow">NEW STORY / 新策划</span>
                <h2>今天想拍什么？</h2>
              </div>
              <span className="pp-generator-step">2-STAGE AI</span>
            </div>

            <PlanQuotaEntitlementCard
              className="pp-membership-card"
              quota={quota}
              featureLabel="拍照策划"
              guest={!authed}
              onOpenMembership={openMembership}
            />

            <label className="pp-field pp-field--hero">
              <span>拍摄主题</span>
              <input
                value={form.topic}
                onChange={(event) => patchForm('topic', event.target.value)}
                placeholder="例如：JK 校园、海边夏日、城市漫游"
                maxLength={80}
              />
            </label>

            <label className="pp-field pp-story-field">
              <span>
                剧情设定
                <small>
                  可选；填写后 AI 会严格按你的剧情拆解，不会自行改主线
                </small>
              </span>
              <textarea
                rows={4}
                value={form.story || ''}
                onChange={(event) => patchForm('story', event.target.value)}
                placeholder="大概写一下故事即可，例如：女生放学后在老街等朋友，两人沿着旧街慢慢走到海边，在日落时告别。"
                maxLength={800}
              />
            </label>

            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>人数</span>
                <PlanSelect
                  value={form.peopleCount}
                  onChange={(event) =>
                    updatePeopleCount(Number(event.target.value))
                  }
                >
                  {[1, 2, 3, 4, 5, 6].map((count) => (
                    <option key={count} value={count}>{count} 人</option>
                  ))}
                </PlanSelect>
              </label>
              <div className="pp-field">
                <span>预计时长</span>
                <div className="pp-chip-group pp-chip-group--compact">
                  {DURATION_PRESETS.map((duration) => (
                    <button
                      key={duration}
                      type="button"
                      className={form.duration === duration ? 'is-active' : ''}
                      onClick={() => patchForm('duration', duration)}
                    >
                      {duration}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pp-form-row pp-form-row--2">
              <div className="pp-field">
                <span>季节 <small>按当前日期自动计算</small></span>
                <div className="pp-season-badge">
                  <strong>{currentSeason}</strong>
                  <small>自动识别</small>
                </div>
              </div>
              <div className="pp-field">
                <span>时间段 <small>可点击或直接输入</small></span>
                <input
                  value={form.timePeriod || ''}
                  onChange={(event) =>
                    patchForm('timePeriod', event.target.value)
                  }
                  placeholder="例如：午后、傍晚、夜晚"
                  maxLength={80}
                  list="pp-home-time-periods"
                />
                <datalist id="pp-home-time-periods">
                  {TIME_PERIOD_PRESETS.map((period) => (
                    <option key={period} value={period} />
                  ))}
                </datalist>
                <div className="pp-chip-group pp-chip-group--compact">
                  {TIME_PERIOD_PRESETS.map((period) => (
                    <button
                      key={period}
                      type="button"
                      className={
                        form.timePeriod === period ? 'is-active' : ''
                      }
                      onClick={() => patchForm('timePeriod', period)}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pp-field">
              <span>天气 <small>可选择，也可以输入自定义天气</small></span>
              <input
                value={form.weather || ''}
                onChange={(event) => patchForm('weather', event.target.value)}
                placeholder="例如：晴朗、多云、小雨、雪、雾"
                maxLength={80}
                list="pp-home-weather-presets"
              />
              <datalist id="pp-home-weather-presets">
                {WEATHER_PRESETS.map((weather) => (
                  <option key={weather} value={weather} />
                ))}
              </datalist>
              <div className="pp-chip-group">
                {WEATHER_PRESETS.map((weather) => (
                  <button
                    key={weather}
                    type="button"
                    className={form.weather === weather ? 'is-active' : ''}
                    onClick={() => patchForm('weather', weather)}
                  >
                    {weather}
                  </button>
                ))}
              </div>
            </div>

            <div className="pp-field pp-character-field">
              <span>
                角色设定
                <small>填写角色名和性别，AI 会按顺序写入角色卡</small>
              </span>
              <div className="pp-character-list">
                {characterRows.map((character, index) => (
                  <div className="pp-character-row" key={index}>
                    <span className="pp-character-row__index">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <input
                      value={character.name}
                      onChange={(event) =>
                        updateCharacter(index, 'name', event.target.value)
                      }
                      placeholder={`角色 ${index + 1} 姓名，例如：林知夏`}
                      maxLength={60}
                      aria-label={`角色 ${index + 1} 姓名`}
                    />
                    <PlanSelect
                      value={character.gender}
                      onChange={(event) =>
                        updateCharacter(index, 'gender', event.target.value)
                      }
                      aria-label={`角色 ${index + 1} 性别`}
                    >
                      {GENDER_OPTIONS.map((gender) => (
                        <option key={gender} value={gender}>
                          {gender}
                        </option>
                      ))}
                    </PlanSelect>
                  </div>
                ))}
              </div>
            </div>

            <label className="pp-field">
              <span>场景偏好 <small>可选，用逗号分隔</small></span>
              <input
                value={form.scenePreference}
                onChange={(event) => patchForm('scenePreference', event.target.value)}
                placeholder="例如：教学楼走廊、操场、放学街口"
                maxLength={300}
              />
            </label>

            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>服装 <small>可选，可填写多套</small></span>
                <input
                  value={form.wardrobe || ''}
                  onChange={(event) => patchForm('wardrobe', event.target.value)}
                  placeholder="例如：JK 制服、白衬衫、百褶裙"
                  maxLength={400}
                />
              </label>
              <label className="pp-field">
                <span>道具 <small>可选，可填写多个</small></span>
                <input
                  value={form.props || ''}
                  onChange={(event) => patchForm('props', event.target.value)}
                  placeholder="例如：旧相机、透明雨伞、帆布包"
                  maxLength={400}
                />
              </label>
            </div>

            <label className="pp-field">
              <span>情绪关键词 <small>可选</small></span>
              <input
                value={form.mood}
                onChange={(event) => patchForm('mood', event.target.value)}
                placeholder="例如：克制、期待、松弛、暮色余韵"
                maxLength={200}
              />
            </label>

            <div className="pp-field">
              <span>拍摄风格 <small>可直接输入任意自定义风格</small></span>
              <input
                value={form.theme || ''}
                onChange={(event) => patchForm('theme', event.target.value)}
                placeholder="例如：电影感纪实、雨天情绪片、千禧复古"
                maxLength={120}
                list="pp-home-style-presets"
              />
              <datalist id="pp-home-style-presets">
                {THEME_PRESETS.map((theme) => (
                  <option key={theme} value={theme} />
                ))}
              </datalist>
              <div className="pp-chip-group">
                {THEME_PRESETS.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    className={form.theme === theme ? 'is-active' : ''}
                    onClick={() => patchForm('theme', theme)}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            <div className="pp-field pp-preference-field">
              <span>
                姿势偏好
                <small>
                  站、蹲、坐、运动（运动包含跑、跳等动态姿势）；可多选，不选则由 AI 自由安排
                </small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="姿势偏好"
              >
                {PHOTO_POSTURE_PRESETS.map((movement) => {
                  const active = selectedActions.includes(movement);
                  return (
                    <button
                      key={movement}
                      type="button"
                      className={active ? 'is-active' : ''}
                      aria-pressed={active}
                      onClick={() => toggleActionPreference(movement)}
                    >
                      {movement}
                    </button>
                  );
                })}
              </div>
              <div className="pp-custom-entry">
                <input
                  value={customActionInput}
                  onChange={(event) => setCustomActionInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addCustomPreference('actions');
                    }
                  }}
                  aria-label="自定义动作"
                  placeholder="自定义动作，例如：趴在窗台看书"
                  maxLength={40}
                />
                <button
                  type="button"
                  disabled={!customActionInput.trim()}
                  onClick={() => addCustomPreference('actions')}
                >
                  ＋ 添加
                </button>
              </div>
              {customActions.length > 0 ? (
                <div className="pp-selected-customs" aria-label="已添加的自定义动作">
                  {customActions.map((value) => (
                    <button
                      key={value}
                      type="button"
                      title="点击移除"
                      onClick={() => toggleActionPreference(value)}
                    >
                      {value}
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="pp-field pp-preference-field">
              <span>
                拍摄角度偏好
                <small>
                  可多选，最多 8 项；选择“远景 / 中景 / 近景 / 特写”时会同步对应景别
                </small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="拍摄角度偏好"
              >
                {ANGLE_PRESETS.map((preset) => {
                  const active = selectedAngles.includes(preset.value);
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      className={active ? 'is-active' : ''}
                      aria-pressed={active}
                      onClick={() => toggleAnglePreference(preset.value)}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="pp-custom-entry">
                <input
                  value={customAngleInput}
                  onChange={(event) => setCustomAngleInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addCustomPreference('angles');
                    }
                  }}
                  aria-label="自定义拍摄角度"
                  placeholder="自定义角度，例如：低机位 45° 侧俯"
                  maxLength={40}
                />
                <button
                  type="button"
                  disabled={!customAngleInput.trim()}
                  onClick={() => addCustomPreference('angles')}
                >
                  ＋ 添加
                </button>
              </div>
              {customAngles.length > 0 ? (
                <div className="pp-selected-customs" aria-label="已添加的自定义角度">
                  {customAngles.map((value) => (
                    <button
                      key={value}
                      type="button"
                      title="点击移除"
                      onClick={() => toggleAnglePreference(value)}
                    >
                      {value}
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="pp-field pp-preference-field">
              <span>
                可用镜头焦段
                <small>
                  可选，最多 8 项；生成方案只会使用这些焦段，不选则使用默认焦段搭配
                </small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="可用镜头焦段"
              >
                {FOCAL_LENGTHS.map((focal) => {
                  const active = selectedFocals.includes(focal);
                  return (
                    <button
                      key={focal}
                      type="button"
                      className={active ? 'is-active' : ''}
                      aria-pressed={active}
                      onClick={() => toggleFocalPreference(focal)}
                    >
                      {focal}mm
                    </button>
                  );
                })}
              </div>
              <div className="pp-custom-entry">
                <input
                  type="number"
                  min={MIN_FOCAL_LENGTH}
                  max={MAX_FOCAL_LENGTH}
                  step={1}
                  value={customFocalInput}
                  onChange={(event) => setCustomFocalInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addCustomFocal();
                    }
                  }}
                  aria-label="自定义镜头焦段"
                  placeholder={`输入你实际拥有的焦段，例如 28、40、70（${MIN_FOCAL_LENGTH}-${MAX_FOCAL_LENGTH}mm）`}
                />
                <button
                  type="button"
                  disabled={!customFocalInput.trim()}
                  onClick={addCustomFocal}
                >
                  ＋ 添加
                </button>
              </div>
              {customFocals.length > 0 ? (
                <div className="pp-selected-customs" aria-label="已添加的自定义焦段">
                  {customFocals.map((value) => (
                    <button
                      key={value}
                      type="button"
                      title="点击移除"
                      onClick={() => toggleFocalPreference(value)}
                    >
                      {value}mm
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {error && <div className="pp-alert is-danger" role="alert">{error}</div>}

            <button
              type="submit"
              className="pp-generate-submit"
              disabled={generating || generatingTemplate}
            >
              <span>
                {!authed
                  ? '登录后使用 AI 生成'
                  : generating
                    ? '正在写故事骨架与镜头…'
                    : '生成拍摄剧本'}
              </span>
              <small>
                {!authed
                  ? '游客可使用下方本地模板'
                  : generating
                    ? 'AI 两阶段生成中，请稍候'
                    : '角色 → 场景 → 镜头 → 现场'}
              </small>
            </button>
            <button
              type="button"
              className="pp-template-button"
              disabled={
                generating ||
                generatingTemplate ||
                (authed && !navigator.onLine)
              }
              onClick={() => void handleTemplateGenerate()}
            >
              {generatingTemplate
                ? '正在创建模板…'
                : authed
                  ? '跳过 AI，直接用本地模板生成'
                  : '使用本地模板生成（游客可用）'}
            </button>
            <p className="pp-generator-hint">
              {authed
                ? 'AI 生成每次消耗 1 次本月额度，会员不限次数；本地模板不扣 AI 次数。API Key 仅保存在后端。'
                : '游客可直接创建本地模板并编辑；AI 生成、云端保存、导出和分享需要登录。'}
            </p>
          </form>
        </section>

        <section className="pp-recent-section">
          <div className="pp-section-heading">
            <div>
              <span className="pp-eyebrow">ARCHIVE / 我的策划</span>
              <h2>最近项目</h2>
            </div>
            <div className="pp-recent-actions">
              {lastSnapshotAvailable && (
                <button
                  type="button"
                  className="pp-button is-ghost"
                  onClick={() => void openLastCached()}
                >
                  {authed ? '打开最近离线缓存' : '继续上次本地草稿'}
                </button>
              )}
              <button type="button" className="pp-button is-ghost" onClick={() => void refreshList()}>
                刷新列表
              </button>
            </div>
          </div>

          {loadingList ? (
            <div className="pp-project-skeleton-grid">
              {[0, 1, 2].map((item) => <div key={item} className="pp-project-skeleton" />)}
            </div>
          ) : projects.length === 0 ? (
            <div className="pp-empty-projects">
              <span className="pp-eyebrow">NO STORY YET</span>
              <h3>还没有拍摄策划</h3>
              <p>
                {authed
                  ? '在上方输入一个主题，第一份角色驱动拍摄剧本会出现在这里。'
                  : '在上方输入主题并使用本地模板生成；游客草稿只保存在当前浏览器，登录后可使用 AI 与云端项目。'}
              </p>
            </div>
          ) : (
            <div className="pp-project-grid">
              {projects.map((item, index) => {
                const progress =
                  item.plannedCount > 0
                    ? Math.round((item.doneCount / item.plannedCount) * 100)
                    : 0;
                return (
                  <article
                    key={item.id}
                    className="pp-project-card"
                    onClick={() => void openProject(item)}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void openProject(item);
                    }}
                  >
                    <div className={`pp-project-card__cover pp-project-cover--${index % 4}`}>
                      <span className="pp-mono">ROLL {String(index + 1).padStart(2, '0')}</span>
                      <strong>{String(item.shotCount).padStart(2, '0')}</strong>
                      <small>FRAMES</small>
                      <div className="pp-project-card__frame" />
                    </div>
                    <div className="pp-project-card__body">
                      <div className="pp-project-card__tags">
                        <span>{item.mode === 'ai' ? 'AI 生成' : '模板兜底'}</span>
                        {item.share?.enabled && <span className="is-share">分享中</span>}
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.storyPremise || item.theme || item.topic}</p>
                      <div className="pp-project-card__meta">
                        <span>{item.roleCount} 角色</span>
                        <span>{item.sceneCount} 场景</span>
                        <span>{item.shotCount} 镜头</span>
                      </div>
                      <div className="pp-project-progress">
                        <div><span style={{ width: `${progress}%` }} /></div>
                        <small>{item.doneCount} / {item.plannedCount} 张 · {progress}%</small>
                      </div>
                      <footer>
                        <span>{formatDate(item.updatedAt)}</span>
                        <div>
                          <button
                            type="button"
                            className={deleteTarget === item.id ? 'is-danger' : ''}
                            disabled={deleting && deleteTarget === item.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDelete(item);
                            }}
                          >
                            {deleteTarget === item.id ? '确认删除' : '删除'}
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void openProject(item);
                            }}
                          >
                            {openingId === item.id ? '打开中…' : '打开策划 →'}
                          </button>
                        </div>
                      </footer>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default PhotoPlanPage;
