import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VIDEO_ASPECT_RATIOS } from '../schema';
import {
  TIME_PERIOD_PRESETS,
  WEATHER_PRESETS,
  getCurrentSeason,
} from '@/common/planConditions';
import type { AspectRatio, ProjectDoc } from '../types';

interface Props {
  visible: boolean;
  project: ProjectDoc;
  onClose: () => void;
  onSubmit: (project: ProjectDoc) => void;
}

const VIDEO_TYPES = ['剧情短片', '短视频', '口播讲解', '宣传片', 'MV', '广告创意'];
const STYLE_PRESETS = ['电影感纪实', '雨夜情绪片', '日系清新', '复古胶片', '悬疑冷调', '温暖生活流'];

function splitList(value: string, limit: number): string[] {
  const seen = new Set<string>();
  return value.split(/[,，、/|;；\n]+/).map((s) => s.trim()).filter((s) => {
    if (!s || seen.has(s)) return false;
    seen.add(s);
    return true;
  }).slice(0, limit);
}

const VideoProjectSettingsModal: React.FC<Props> = ({ visible, project, onClose, onSubmit }) => {
  const [title, setTitle] = useState(project.title);
  const [videoType, setVideoType] = useState(project.videoType);
  const [theme, setTheme] = useState(project.theme);
  const [weather, setWeather] = useState(project.weather || '晴朗');
  const [timePeriod, setTimePeriod] = useState(project.timePeriod || '午后');
  const [duration, setDuration] = useState(project.totalDurationSec);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(project.aspectRatio);
  const [storyPremise, setStoryPremise] = useState(project.storyPremise);
  const [lightingPlan, setLightingPlan] = useState(project.lightingPlan);
  const [soundPlan, setSoundPlan] = useState(project.soundPlan);
  const [editingPlan, setEditingPlan] = useState(project.editingPlan);
  const [moodText, setMoodText] = useState(project.mood.join('、'));
  const [paletteText, setPaletteText] = useState(project.colorPalette.join(', '));
  const snapshotRef = useRef(project);
  snapshotRef.current = project;

  useEffect(() => {
    if (!visible) return;
    const doc = snapshotRef.current;
    setTitle(doc.title);
    setVideoType(doc.videoType);
    setTheme(doc.theme);
    setWeather(doc.weather || '晴朗');
    setTimePeriod(doc.timePeriod || '午后');
    setDuration(doc.totalDurationSec);
    setAspectRatio(doc.aspectRatio);
    setStoryPremise(doc.storyPremise);
    setLightingPlan(doc.lightingPlan);
    setSoundPlan(doc.soundPlan);
    setEditingPlan(doc.editingPlan);
    setMoodText(doc.mood.join('、'));
    setPaletteText(doc.colorPalette.join(', '));
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;
  const currentSeason = getCurrentSeason();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      ...project,
      title: title.trim(),
      videoType: videoType.trim() || '剧情短片',
      theme: theme.trim() || '电影感纪实',
      season: currentSeason,
      weather: weather.trim() || '晴朗',
      timePeriod: timePeriod.trim() || '午后',
      totalDurationSec: Math.max(15, Math.min(300, Number(duration) || 60)),
      aspectRatio,
      storyPremise: storyPremise.trim(),
      lightingPlan: lightingPlan.trim(),
      soundPlan: soundPlan.trim(),
      editingPlan: editingPlan.trim(),
      mood: splitList(moodText, 10),
      colorPalette: splitList(paletteText, 8),
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="pp-entity-modal pp-project-settings-modal" role="dialog" aria-modal="true" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">VIDEO SETTINGS / 视频设定</span>
            <h2>编辑视频主题与拍摄设定</h2>
            <p>标题、类型、画幅、总时长、风格、光线、声音与剪辑思路均可完整修改。</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">×</button>
        </header>
        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--3">
            <label className="pp-field"><span>视频标题</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required /></label>
            <label className="pp-field"><span>总时长（秒）</span><input type="number" min={15} max={300} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></label>
            <div className="pp-field"><span>当前季节 <small>按系统日期自动计算</small></span><div className="pp-season-badge"><strong>{currentSeason}</strong><small>自动识别</small></div></div>
          </div>
          <div className="pp-form-row pp-form-row--3">
            <label className="pp-field"><span>视频类型</span><select value={videoType} onChange={(e) => setVideoType(e.target.value)}>{VIDEO_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="pp-field"><span>画幅</span><select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>{VIDEO_ASPECT_RATIOS.map((v) => <option key={v} value={v}>{v === '9:16' ? '9:16 竖屏' : v === '16:9' ? '16:9 横屏' : v}</option>)}</select></label>
            <label className="pp-field"><span>拍摄风格</span><input value={theme} onChange={(e) => setTheme(e.target.value)} list="vp-project-style-list" placeholder="可自由输入" /><datalist id="vp-project-style-list">{STYLE_PRESETS.map((v) => <option key={v} value={v} />)}</datalist></label>
          </div>
          <div className="pp-chip-group">
            {STYLE_PRESETS.map((preset) => <button key={preset} type="button" className={theme === preset ? 'is-active' : ''} onClick={() => setTheme(preset)}>{preset}</button>)}
          </div>
          <div className="pp-form-row pp-form-row--2">
            <div className="pp-field">
              <span>天气</span>
              <input value={weather} onChange={(e) => setWeather(e.target.value)} maxLength={80} list="vp-settings-weather" />
              <datalist id="vp-settings-weather">{WEATHER_PRESETS.map((item) => <option key={item} value={item} />)}</datalist>
              <div className="pp-chip-group pp-chip-group--compact">{WEATHER_PRESETS.map((item) => <button key={item} type="button" className={weather === item ? 'is-active' : ''} onClick={() => setWeather(item)}>{item}</button>)}</div>
            </div>
            <div className="pp-field">
              <span>时间段</span>
              <input value={timePeriod} onChange={(e) => setTimePeriod(e.target.value)} maxLength={80} list="vp-settings-time-periods" />
              <datalist id="vp-settings-time-periods">{TIME_PERIOD_PRESETS.map((item) => <option key={item} value={item} />)}</datalist>
              <div className="pp-chip-group pp-chip-group--compact">{TIME_PERIOD_PRESETS.map((item) => <button key={item} type="button" className={timePeriod === item ? 'is-active' : ''} onClick={() => setTimePeriod(item)}>{item}</button>)}</div>
            </div>
          </div>
          <label className="pp-field"><span>一句话故事</span><textarea rows={3} value={storyPremise} onChange={(e) => setStoryPremise(e.target.value)} maxLength={1400} /></label>
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field"><span>光线计划</span><textarea rows={3} value={lightingPlan} onChange={(e) => setLightingPlan(e.target.value)} maxLength={1400} /></label>
            <label className="pp-field"><span>声音计划</span><textarea rows={3} value={soundPlan} onChange={(e) => setSoundPlan(e.target.value)} maxLength={1400} /></label>
          </div>
          <label className="pp-field vp-editing-field">
            <span>剪辑思路 <small>开场钩子、节奏、转场、声画衔接与结尾处理</small></span>
            <textarea
              rows={4}
              value={editingPlan}
              onChange={(e) => setEditingPlan(e.target.value)}
              maxLength={1800}
              placeholder="例如：开场先给环境与人物处境，第一场到第二场用动作顺切，中段加快剪辑频率，结尾留 1-2 秒环境声余韵。"
            />
          </label>
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field"><span>情绪标签</span><input value={moodText} onChange={(e) => setMoodText(e.target.value)} placeholder="克制、期待、紧张" /></label>
            <label className="pp-field"><span>色彩计划</span><input value={paletteText} onChange={(e) => setPaletteText(e.target.value)} placeholder="#D9CBB4, #728184" /></label>
          </div>
        </div>
        <footer className="pp-modal-foot">
          <span className="pp-hint">保存后写入本机缓存并自动同步。</span>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>取消</button>
            <button type="submit" className="pp-button is-primary" disabled={!title.trim()}>保存视频设定</button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default VideoProjectSettingsModal;
