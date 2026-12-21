import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createVideoPlanApi,
  deleteVideoPlanApi,
  generateVideoPlanApi,
  getVideoPlanApi,
  listVideoPlansApi,
  videoApiError,
} from './api';
import { createVideoTemplate } from './template';
import { validateVideoProject } from './schema';
import {
  GENDER_OPTIONS,
  TIME_PERIOD_PRESETS,
  WEATHER_PRESETS,
  getCurrentSeason,
  resizeCharacters,
} from '@/common/planConditions';
import { getVideoSnapshot, videoOwnerScope } from './offlineStore';
import { registerPlanServiceWorker } from '../PhotoPlan/pwa';
import { usePhotoPlanTheme } from '../PhotoPlan/usePhotoPlanTheme';
import PlanPalettePicker from '../PhotoPlan/components/PlanPalettePicker';
import {
  PlanQuotaEntitlementCard,
  getPlanQuotaChipText,
} from '@/components/MembershipEntitlement';
import { useLoginGuard } from '@/hooks/useLoginGuard';
import type { AspectRatio, GenerateInput, ProjectDoc, ProjectSummary, Quota, ShareStatus } from './types';
import VideoPlanWorkspace from './VideoPlanWorkspace';
import './video-plan.scss';

const LAST_KEY = 'fishdream.videoPlan.lastProjectId';
function guestVideoScope(id: string): string {
  return `guest:${id}`;
}
const VIDEO_TYPES = ['剧情短片', '短视频', '口播讲解', '宣传片', 'MV', '广告创意'];
const STYLE_PRESETS = ['电影感纪实', '雨夜情绪片', '日系清新', '复古胶片', '悬疑冷调', '温暖生活流'];
const DURATION_PRESETS = [15, 30, 60, 120, 180, 300];
const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string }> = [
  { value: '9:16', label: '9:16 竖屏' },
  { value: '16:9', label: '16:9 横屏' },
  { value: '1:1', label: '1:1 方形' },
  { value: '4:5', label: '4:5 竖版' },
];

function createInitialForm(): GenerateInput {
  return {
    topic: '',
    season: getCurrentSeason(),
    weather: '晴朗',
    timePeriod: '午后',
    characters: resizeCharacters([], 1),
    videoType: '剧情短片',
    durationSec: 60,
    aspectRatio: '9:16',
    peopleCount: 1,
    scenePreference: '',
    mood: '',
    theme: '电影感纪实',
    wardrobe: '',
    props: '',
    dialogueStyle: '自然口语、短句、贴合人物',
  };
}

interface CurrentWorkspace {
  key: string;
  project: ProjectDoc;
  baseProject: ProjectDoc;
  revision: number;
  updatedAt: string;
  dirty: boolean;
  shareStatus?: ShareStatus;
}

function formatDate(value: string): string {
  if (!value) return '刚刚更新';
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  const left = seconds % 60;
  return left ? `${minutes} 分 ${left} 秒` : `${minutes} 分钟`;
}

const VideoPlanPage: React.FC = () => {
  const navigate = useNavigate();
  const { authed, requireLogin } = useLoginGuard();
  const { paletteId, setPaletteId } = usePhotoPlanTheme();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [form, setForm] = useState<GenerateInput>(createInitialForm);
  const [generating, setGenerating] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [current, setCurrent] = useState<CurrentWorkspace | null>(null);
  const [openingId, setOpeningId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [cachedLast, setCachedLast] = useState(false);

  const refreshList = useCallback(async () => {
    if (!authed) {
      setProjects([]);
      setQuota(null);
      setLoadingList(false);
      return;
    }
    try {
      const response = await listVideoPlansApi();
      if (response.data) {
        setProjects(response.data.projects || []);
        setQuota(response.data.quota || null);
      }
    } catch { /* 离线保留旧列表 */ } finally { setLoadingList(false); }
  }, [authed]);

  useEffect(() => {
    void registerPlanServiceWorker();
    void refreshList();
    try {
      const id = localStorage.getItem(LAST_KEY);
      if (id) {
        const scope = authed ? videoOwnerScope(id) : guestVideoScope(id);
        void getVideoSnapshot(scope).then((s) => setCachedLast(Boolean(s)));
      }
    } catch { /* noop */ }
  }, [authed, refreshList]);

  const openLocal = useCallback(async (id: string, shareStatus?: ShareStatus, message?: string) => {
    const scope = authed ? videoOwnerScope(id) : guestVideoScope(id);
    const snapshot = await getVideoSnapshot(scope);
    if (!snapshot) return false;
    const checked = validateVideoProject(snapshot.project);
    if (!checked.ok) return false;
    const baseChecked = validateVideoProject(snapshot.baseProject);
    setCurrent({
      key: `${id}:${Date.now()}`, project: checked.data,
      baseProject: baseChecked.ok ? baseChecked.data : checked.data,
      revision: snapshot.revision, updatedAt: snapshot.updatedAt,
      dirty: snapshot.dirty, shareStatus,
    });
    try { localStorage.setItem(LAST_KEY, id); } catch { /* noop */ }
    setError(''); setWarning(message || '');
    return true;
  }, [authed]);

  const openProject = useCallback(async (summary: ProjectSummary) => {
    setOpeningId(summary.id); setError(''); setWarning('');
    try {
      if (!navigator.onLine) {
        const ok = await openLocal(summary.id, summary.share, '当前离线，已从 IndexedDB 打开缓存版本');
        if (!ok) setError('该视频策划尚未缓存到本机，联网后才能首次打开');
        return;
      }
      const response = await getVideoPlanApi(summary.id);
      if (!response.data) throw response.error || new Error('加载失败');
      const checked = validateVideoProject(response.data.project);
      if (!checked.ok) throw new Error(checked.message);
      setCurrent({ key: `${summary.id}:${Date.now()}`, project: checked.data, baseProject: checked.data, revision: response.data.revision, updatedAt: response.data.updatedAt, dirty: false, shareStatus: response.data.share });
      try { localStorage.setItem(LAST_KEY, summary.id); } catch { /* noop */ }
    } catch (err) {
      const ok = await openLocal(summary.id, summary.share, '服务暂时不可用，已打开本机缓存');
      if (!ok) setError(videoApiError(err, '打开视频策划失败'));
    } finally { setOpeningId(''); }
  }, [openLocal]);

  const patchForm = <K extends keyof GenerateInput>(key: K, value: GenerateInput[K]) =>
    setForm((old) => ({ ...old, [key]: value }));

  const currentSeason = getCurrentSeason();
  const characterRows = resizeCharacters(
    form.characters,
    form.peopleCount || 1
  );
  const buildFormPayload = (): GenerateInput => ({
    ...form,
    topic: String(form.topic || '').trim(),
    season: getCurrentSeason(),
    characters: resizeCharacters(form.characters, form.peopleCount || 1),
  });
  const updatePeopleCount = (count: number) => {
    setForm((currentForm) => ({
      ...currentForm,
      peopleCount: count,
      characters: resizeCharacters(currentForm.characters, count),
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
        currentForm.peopleCount || 1
      );
      next[index] = { ...next[index], [key]: value };
      return { ...currentForm, characters: next };
    });
  };

  const handleGenerate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!requireLogin('使用 AI 生成视频策划')) return;
    if ((form.topic || '').trim().length < 2) { setError('请输入至少 2 个字的视频主题'); return; }
    setGenerating(true); setError(''); setWarning('');
    try {
      const payload = buildFormPayload();
      const response = await generateVideoPlanApi(payload);
      if (!response.data) throw response.error || new Error('AI 生成失败');
      let checked = validateVideoProject(response.data.project);
      let project: ProjectDoc;
      if (checked.ok) project = checked.data;
      else {
        const created = await createVideoPlanApi(createVideoTemplate(payload));
        if (!created.data) throw created.error || new Error('模板保存失败');
        checked = validateVideoProject(created.data.project);
        if (!checked.ok) throw new Error(checked.message);
        project = checked.data;
        setWarning('AI 返回结构未通过前端校验，已自动使用本地模板');
        setCurrent({ key: `${project.id}:${Date.now()}`, project, baseProject: project, revision: created.data.revision, updatedAt: created.data.updatedAt, dirty: false, shareStatus: created.data.share });
        try { localStorage.setItem(LAST_KEY, project.id); } catch { /* noop */ }
        void refreshList();
        return;
      }
      setCurrent({ key: `${project.id}:${Date.now()}`, project, baseProject: project, revision: response.data.revision, updatedAt: response.data.updatedAt, dirty: false });
      if (response.data.quota) setQuota(response.data.quota);
      if (response.data.fallback) setWarning(response.data.warning || '本次使用本地模板生成');
      try { localStorage.setItem(LAST_KEY, project.id); } catch { /* noop */ }
      void refreshList();
    } catch (err) { setError(videoApiError(err, '生成视频策划失败，请稍后重试')); }
    finally { setGenerating(false); }
  };

  const handleTemplate = async () => {
    if ((form.topic || '').trim().length < 2) { setError('请先填写至少 2 个字的视频主题'); return; }
    setTemplateBusy(true); setError('');
    try {
      const local = createVideoTemplate(buildFormPayload());
      if (!authed) {
        const checked = validateVideoProject(local);
        if (!checked.ok) throw new Error(checked.message);
        setCurrent({
          key: `guest:${checked.data.id}:${Date.now()}`,
          project: checked.data,
          baseProject: checked.data,
          revision: 1,
          updatedAt: '',
          dirty: false,
        });
        try { localStorage.setItem(LAST_KEY, checked.data.id); } catch { /* noop */ }
        setCachedLast(true);
        return;
      }
      const created = await createVideoPlanApi(local);
      if (!created.data) throw created.error || new Error('模板保存失败');
      const checked = validateVideoProject(created.data.project);
      if (!checked.ok) throw new Error(checked.message);
      setCurrent({ key: `${checked.data.id}:${Date.now()}`, project: checked.data, baseProject: checked.data, revision: created.data.revision, updatedAt: created.data.updatedAt, dirty: false, shareStatus: created.data.share });
      try { localStorage.setItem(LAST_KEY, checked.data.id); } catch { /* noop */ }
      void refreshList();
    } catch (err) { setError(videoApiError(err, '模板保存失败，请确认网络连接')); }
    finally { setTemplateBusy(false); }
  };

  const handleDelete = async (summary: ProjectSummary) => {
    if (deleteTarget !== summary.id) { setDeleteTarget(summary.id); return; }
    setDeleting(true);
    try {
      const response = await deleteVideoPlanApi(summary.id);
      if (response.error) throw response.error;
      setProjects((items) => items.filter((item) => item.id !== summary.id));
      setDeleteTarget('');
    } catch (err) { setError(videoApiError(err, '删除失败')); }
    finally { setDeleting(false); }
  };

  const goHome = useCallback(() => { setCurrent(null); setError(''); setWarning(''); void refreshList(); }, [refreshList]);

  const openMembership = () => {
    if (!requireLogin('查看会员权益')) return;
    navigate('/profile?tab=membership');
  };

  if (current) {
    return (
      <div className="pp-page pp-page--workspace vp-page">
        {warning && <div className="pp-workspace-banner"><span>{warning}</span><button type="button" onClick={() => setWarning('')}>知道了</button></div>}
        <VideoPlanWorkspace
          key={current.key} initialProject={current.project} initialBaseProject={current.baseProject}
          initialRevision={current.revision} initialUpdatedAt={current.updatedAt} initialDirty={current.dirty}
          permission="owner" scope={authed ? videoOwnerScope(current.project.id) : guestVideoScope(current.project.id)}
          guestMode={!authed} initialShareStatus={current.shareStatus}
          quota={quota || undefined} paletteId={paletteId} onPaletteChange={setPaletteId}
          onBack={goHome} onOpenProjects={goHome}
          onNewPlan={() => { setCurrent(null); setForm(createInitialForm()); goHome(); }}
          onSyncSuccess={(project, revision, updatedAt) => {
            setCurrent((old) => old ? { ...old, project, baseProject: project, revision, updatedAt, dirty: false } : old);
            setProjects((items) => items.map((item) => item.id === project.id ? {
              ...item, title: project.title, videoType: project.videoType, revision, updatedAt,
              shotCount: project.shots.length,
              plannedCount: project.shots.reduce((s, x) => s + x.plannedTakes, 0),
              doneCount: project.shots.reduce((s, x) => s + x.completedTakes, 0),
            } : item));
          }}
        />
      </div>
    );
  }

  return (
    <div className="pp-page pp-home-page vp-home-page">
      <header className="pp-home-nav">
        <div className="pp-home-brand"><span className="pp-brand-mark">VP</span><div><strong>VIDEO STORY</strong><span>视频策划 · AI 分镜与机位</span></div></div>
        <div className="pp-home-nav__right">
          <span className="pp-quota-chip">{authed ? getPlanQuotaChipText(quota) : '游客模式 · 本地可用'}</span>
          <PlanPalettePicker paletteId={paletteId} onChange={setPaletteId} compact />
          <button type="button" className="pp-button is-ghost" onClick={openMembership}>会员权益</button>
        </div>
      </header>

      <main className="pp-home-main">
        <section className="pp-home-hero">
          <div className="pp-home-intro">
            <span className="pp-eyebrow">AI VIDEO BLOCKING &amp; SHOT PLANNER</span>
            <h1>把一句创意，<br />拆成可以直接<em>开拍</em>的视频镜头。</h1>
            <p>AI 先生成故事骨架与角色，再逐场拆解镜头时长、摄影机位、人物站位、走位、台词、表情、动作、运镜与声音。支持俯视机位图、现场执行、二维码分享与离线使用。</p>
            <ol className="pp-home-flow">
              <li><span>01</span><strong>主题设定</strong><small>季节、天气、角色与时间段</small></li>
              <li><span>02</span><strong>故事骨架</strong><small>角色、场景与情绪节拍</small></li>
              <li><span>03</span><strong>机位台词</strong><small>站位、动作、表情、对白</small></li>
              <li><span>04</span><strong>现场执行</strong><small>机位图、拍完计数、离线同步</small></li>
            </ol>
            <div className="pp-home-visual vp-home-visual" aria-hidden="true"><div className="pp-home-frame pp-home-frame--one"><span>CAM A · 35mm</span></div><div className="pp-home-frame pp-home-frame--two"><span>FOV 56° · 中景</span></div><div className="pp-home-frame pp-home-frame--three"><span>CAM B · 85mm</span></div></div>
          </div>

          <form className="pp-generator-card vp-generator-card" onSubmit={(e) => void handleGenerate(e)}>
            <div className="pp-generator-head"><div><span className="pp-eyebrow">NEW VIDEO / 新视频策划</span><h2>今天想拍什么视频？</h2></div><span className="pp-generator-step">AI SHOT PLAN</span></div>
            <PlanQuotaEntitlementCard
              className="pp-membership-card"
              quota={quota}
              featureLabel="视频策划"
              guest={!authed}
              onOpenMembership={openMembership}
            />
            <label className="pp-field pp-field--hero"><span>视频主题 / 故事或产品</span><input value={form.topic} onChange={(e) => patchForm('topic', e.target.value)} placeholder="例如：雨夜校园重逢短片、咖啡店 30 秒宣传片" maxLength={100} /></label>
            <div className="pp-field"><span>视频类型</span><div className="pp-chip-group">{VIDEO_TYPES.map((value) => <button key={value} type="button" className={form.videoType === value ? 'is-active' : ''} onClick={() => patchForm('videoType', value)}>{value}</button>)}</div></div>
            <div className="pp-form-row pp-form-row--2">
              <div className="pp-field"><span>画幅</span><div className="pp-chip-group vp-chip-grid">{ASPECT_OPTIONS.map((opt) => <button key={opt.value} type="button" className={form.aspectRatio === opt.value ? 'is-active' : ''} onClick={() => patchForm('aspectRatio', opt.value)}>{opt.label}</button>)}</div></div>
              <label className="pp-field"><span>出镜人数</span><select value={form.peopleCount} onChange={(e) => updatePeopleCount(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} 人</option>)}</select></label>
            </div>
            <div className="pp-field"><span>目标总时长</span><div className="pp-chip-group vp-duration-grid">{DURATION_PRESETS.map((seconds) => <button key={seconds} type="button" className={form.durationSec === seconds ? 'is-active' : ''} onClick={() => patchForm('durationSec', seconds)}>{formatDuration(seconds)}</button>)}</div></div>
            <label className="pp-field"><span>场景偏好 <small>地点或空间气质，用逗号分隔</small></span><input value={form.scenePreference} onChange={(e) => patchForm('scenePreference', e.target.value)} placeholder="例如：教学楼长廊、雨夜街口、天台" maxLength={400} /></label>
            <div className="pp-form-row pp-form-row--2">
              <div className="pp-field"><span>季节 <small>按当前日期自动计算</small></span><div className="pp-season-badge"><strong>{currentSeason}</strong><small>自动识别</small></div></div>
              <div className="pp-field"><span>时间段 <small>可点击或直接输入</small></span><input value={form.timePeriod || ''} onChange={(e) => patchForm('timePeriod', e.target.value)} placeholder="例如：午后、傍晚、夜晚" maxLength={80} list="vp-home-time-periods" /><datalist id="vp-home-time-periods">{TIME_PERIOD_PRESETS.map((period) => <option key={period} value={period} />)}</datalist><div className="pp-chip-group pp-chip-group--compact">{TIME_PERIOD_PRESETS.map((period) => <button key={period} type="button" className={form.timePeriod === period ? 'is-active' : ''} onClick={() => patchForm('timePeriod', period)}>{period}</button>)}</div></div>
            </div>
            <div className="pp-field"><span>天气 <small>可选择，也可以输入自定义天气</small></span><input value={form.weather || ''} onChange={(e) => patchForm('weather', e.target.value)} placeholder="例如：晴朗、多云、小雨、雪、雾" maxLength={80} list="vp-home-weather-presets" /><datalist id="vp-home-weather-presets">{WEATHER_PRESETS.map((weather) => <option key={weather} value={weather} />)}</datalist><div className="pp-chip-group">{WEATHER_PRESETS.map((weather) => <button key={weather} type="button" className={form.weather === weather ? 'is-active' : ''} onClick={() => patchForm('weather', weather)}>{weather}</button>)}</div></div>
            <div className="pp-field pp-character-field">
              <span>角色设定 <small>填写角色名和性别，AI 会按顺序写入角色卡</small></span>
              <div className="pp-character-list">
                {characterRows.map((character, index) => (
                  <div className="pp-character-row" key={index}>
                    <span className="pp-character-row__index">{String(index + 1).padStart(2, '0')}</span>
                    <input value={character.name} onChange={(e) => updateCharacter(index, 'name', e.target.value)} placeholder={`角色 ${index + 1} 姓名，例如：林知夏`} maxLength={60} aria-label={`角色 ${index + 1} 姓名`} />
                    <select value={character.gender} onChange={(e) => updateCharacter(index, 'gender', e.target.value)} aria-label={`角色 ${index + 1} 性别`}>{GENDER_OPTIONS.map((gender) => <option key={gender} value={gender}>{gender}</option>)}</select>
                  </div>
                ))}
              </div>
            </div>
            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field"><span>服装</span><input value={form.wardrobe} onChange={(e) => patchForm('wardrobe', e.target.value)} placeholder="例如：黑风衣、白衬衫、百褶裙" maxLength={400} /></label>
              <label className="pp-field"><span>道具</span><input value={form.props} onChange={(e) => patchForm('props', e.target.value)} placeholder="例如：透明雨伞、旧相机、咖啡杯" maxLength={400} /></label>
            </div>
            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field"><span>情绪 / 氛围</span><input value={form.mood} onChange={(e) => patchForm('mood', e.target.value)} placeholder="克制、紧张、温柔、悬疑" maxLength={240} /></label>
              <label className="pp-field"><span>台词风格</span><input value={form.dialogueStyle} onChange={(e) => patchForm('dialogueStyle', e.target.value)} placeholder="自然口语、少对白、旁白感" maxLength={240} /></label>
            </div>
            <div className="pp-field"><span>拍摄风格 <small>可自由输入任意风格</small></span><input value={form.theme} onChange={(e) => patchForm('theme', e.target.value)} placeholder="例如：雨夜情绪片、复古胶片、悬疑冷调" maxLength={120} list="vp-home-style-list" /><datalist id="vp-home-style-list">{STYLE_PRESETS.map((s) => <option key={s} value={s} />)}</datalist><div className="pp-chip-group">{STYLE_PRESETS.map((s) => <button key={s} type="button" className={form.theme === s ? 'is-active' : ''} onClick={() => patchForm('theme', s)}>{s}</button>)}</div></div>
            {error && <div className="pp-alert is-danger" role="alert">{error}</div>}
            <button type="submit" className="pp-generate-submit" disabled={generating || templateBusy}><span>{!authed ? '登录后使用 AI 生成' : generating ? '正在生成故事骨架与视频镜头…' : '生成视频策划'}</span><small>{!authed ? '游客可使用下方本地模板' : generating ? 'AI 正在设计机位、站位与台词' : '故事 → 机位 → 台词 → 现场'}</small></button>
            <button type="button" className="pp-template-button" disabled={generating || templateBusy || (authed && !navigator.onLine)} onClick={() => void handleTemplate()}>{templateBusy ? '正在创建模板…' : authed ? '跳过 AI，直接用本地模板生成' : '使用本地模板生成（游客可用）'}</button>
            <p className="pp-generator-hint">{authed ? 'AI 生成每次消耗 1 次本月额度，会员不限次数；本地模板不扣 AI 次数。API Key 只保存在后端。' : '游客可直接创建本地模板并编辑；AI 生成、云端保存、导出和分享需要登录。'}</p>
          </form>
        </section>

        <section className="pp-recent-section">
          <div className="pp-section-heading">
            <div><span className="pp-eyebrow">VIDEO ARCHIVE / 我的视频策划</span><h2>最近项目</h2></div>
            <div className="pp-recent-actions">{cachedLast && <button type="button" className="pp-button is-ghost" onClick={async () => { const id = localStorage.getItem(LAST_KEY); if (id) await openLocal(id); }}>{authed ? '打开最近离线缓存' : '继续上次本地草稿'}</button>}<button type="button" className="pp-button is-ghost" onClick={() => void refreshList()}>刷新列表</button></div>
          </div>
          {loadingList ? <div className="pp-project-skeleton-grid">{[0, 1, 2].map((i) => <div key={i} className="pp-project-skeleton" />)}</div> : projects.length === 0 ? <div className="pp-empty-projects"><span className="pp-eyebrow">NO VIDEO STORY YET</span><h3>还没有视频策划</h3><p>{authed ? '在上方输入视频主题，AI 会帮你生成第一份可执行分镜。' : '在上方输入主题并使用本地模板生成；游客草稿只保存在当前浏览器，登录后可使用 AI 与云端项目。'}</p></div> : (
            <div className="pp-project-grid">
              {projects.map((item, index) => {
                const progress = item.plannedCount > 0 ? Math.round((item.doneCount / item.plannedCount) * 100) : 0;
                return (
                  <article key={item.id} className="pp-project-card" onClick={() => void openProject(item)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') void openProject(item); }}>
                    <div className={`pp-project-card__cover vp-project-cover pp-project-cover--${index % 4}`}><span className="pp-mono">VIDEO SETUP {String(index + 1).padStart(2, '0')}</span><strong>{String(item.shotCount).padStart(2, '0')}</strong><small>SHOTS</small><div className="pp-project-card__frame vp-project-frame" /></div>
                    <div className="pp-project-card__body">
                      <div className="pp-project-card__tags"><span>{item.mode === 'ai' ? 'AI 生成' : '模板兜底'}</span><span>{item.videoType}</span>{item.share?.enabled && <span className="is-share">分享中</span>}</div>
                      <h3>{item.title}</h3><p>{item.storyPremise || item.theme || item.topic}</p>
                      <div className="pp-project-card__meta"><span>{item.aspectRatio}</span><span>{formatDuration(item.totalDurationSec)}</span><span>{item.roleCount} 角色 · {item.shotCount} 镜头</span></div>
                      <div className="pp-project-progress"><div><span style={{ width: `${progress}%` }} /></div><small>{item.doneCount}/{item.plannedCount} 条 · {progress}%</small></div>
                      <footer><span>{formatDate(item.updatedAt)}</span><div><button type="button" className={deleteTarget === item.id ? 'is-danger' : ''} disabled={deleting && deleteTarget === item.id} onClick={(e) => { e.stopPropagation(); void handleDelete(item); }}>{deleteTarget === item.id ? '确认删除' : '删除'}</button><button type="button" onClick={(e) => { e.stopPropagation(); void openProject(item); }}>{openingId === item.id ? '打开中…' : '打开策划 →'}</button></div></footer>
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

export default VideoPlanPage;
