import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TIME_PERIOD_PRESETS,
  WEATHER_PRESETS,
  getCurrentSeason,
} from '@/common/planConditions';
import type { ProjectDoc } from '../types';

interface Props {
  visible: boolean;
  project: ProjectDoc;
  onClose: () => void;
  onSubmit: (project: ProjectDoc) => void;
}

const STYLE_PRESETS = ['电影感纪实', '日系清新', '复古胶片', '暗调情绪', '国风叙事', '法式松弛'];

function splitList(value: string, maxItems: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  value
    .split(/[,，、/|;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      if (seen.has(item)) return;
      seen.add(item);
      if (result.length < maxItems) result.push(item);
    });
  return result;
}

const ProjectSettingsModal: React.FC<Props> = ({
  visible,
  project,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState(project.title);
  const [theme, setTheme] = useState(project.theme);
  const [weather, setWeather] = useState(project.weather || '晴朗');
  const [timePeriod, setTimePeriod] = useState(project.timePeriod || '午后');
  const [duration, setDuration] = useState(project.duration);
  const [storyPremise, setStoryPremise] = useState(project.storyPremise);
  const [lightPlan, setLightPlan] = useState(project.lightPlan);
  const [moodText, setMoodText] = useState(project.mood.join('、'));
  const [paletteText, setPaletteText] = useState(project.colorPalette.join(', '));
  const projectSnapshotRef = useRef(project);
  projectSnapshotRef.current = project;

  useEffect(() => {
    if (!visible) return;
    const snapshot = projectSnapshotRef.current;
    setTitle(snapshot.title);
    setTheme(snapshot.theme);
    setWeather(snapshot.weather || '晴朗');
    setTimePeriod(snapshot.timePeriod || '午后');
    setDuration(snapshot.duration);
    setStoryPremise(snapshot.storyPremise);
    setLightPlan(snapshot.lightPlan);
    setMoodText(snapshot.mood.join('、'));
    setPaletteText(snapshot.colorPalette.join(', '));
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  const palettePreview = useMemo(
    () =>
      splitList(paletteText, 8).filter((color) =>
        /^#[0-9a-fA-F]{3,8}$/.test(color)
      ),
    [paletteText]
  );

  if (!visible) return null;
  const currentSeason = getCurrentSeason();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    onSubmit({
      ...project,
      title: cleanTitle,
      theme: theme.trim() || '电影感纪实',
      season: currentSeason,
      weather: weather.trim() || '晴朗',
      timePeriod: timePeriod.trim() || '午后',
      duration: duration.trim() || '2 小时',
      storyPremise: storyPremise.trim(),
      lightPlan: lightPlan.trim(),
      mood: splitList(moodText, 10),
      colorPalette: splitList(paletteText, 8),
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form
        className="pp-entity-modal pp-project-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-project-settings-title"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">PROJECT SETTINGS / 策划设定</span>
            <h2 id="pp-project-settings-title">编辑项目主题与风格</h2>
            <p>标题、故事梗概、情绪、光线计划与风格都可以自由修改。</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--3">
            <label className="pp-field">
              <span>项目标题</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                placeholder="例如：放学后的长廊约定"
                required
              />
            </label>
            <label className="pp-field">
              <span>预计拍摄时长</span>
              <input
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                maxLength={60}
                placeholder="例如：2 小时 / 一个下午"
              />
            </label>
            <div className="pp-field">
              <span>当前季节 <small>按系统日期自动计算</small></span>
              <div className="pp-season-badge">
                <strong>{currentSeason}</strong>
                <small>自动识别</small>
              </div>
            </div>
          </div>

          <div className="pp-form-row pp-form-row--2">
            <div className="pp-field">
              <span>天气</span>
              <input
                value={weather}
                onChange={(event) => setWeather(event.target.value)}
                maxLength={80}
                list="pp-settings-weather"
              />
              <datalist id="pp-settings-weather">
                {WEATHER_PRESETS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <div className="pp-chip-group pp-chip-group--compact">
                {WEATHER_PRESETS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={weather === item ? 'is-active' : ''}
                    onClick={() => setWeather(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div className="pp-field">
              <span>时间段</span>
              <input
                value={timePeriod}
                onChange={(event) => setTimePeriod(event.target.value)}
                maxLength={80}
                list="pp-settings-time-periods"
              />
              <datalist id="pp-settings-time-periods">
                {TIME_PERIOD_PRESETS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <div className="pp-chip-group pp-chip-group--compact">
                {TIME_PERIOD_PRESETS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={timePeriod === item ? 'is-active' : ''}
                    onClick={() => setTimePeriod(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pp-field">
            <span>拍摄风格 <small>可直接输入任意自定义风格</small></span>
            <input
              value={theme}
              onChange={(event) => setTheme(event.target.value)}
              maxLength={120}
              placeholder="例如：电影感纪实、复古胶片、雨天情绪片"
              list="pp-project-style-presets"
            />
            <datalist id="pp-project-style-presets">
              {STYLE_PRESETS.map((preset) => (
                <option key={preset} value={preset} />
              ))}
            </datalist>
            <div className="pp-chip-group">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={theme === preset ? 'is-active' : ''}
                  onClick={() => setTheme(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="pp-field">
            <span>一句话故事</span>
            <textarea
              rows={3}
              value={storyPremise}
              onChange={(event) => setStoryPremise(event.target.value)}
              maxLength={1200}
              placeholder="用一两句话描述人物、情绪和故事走向"
            />
          </label>

          <label className="pp-field">
            <span>光线计划</span>
            <textarea
              rows={3}
              value={lightPlan}
              onChange={(event) => setLightPlan(event.target.value)}
              maxLength={1200}
              placeholder="描述整条故事线的光线变化与白平衡方向"
            />
          </label>

          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field">
              <span>情绪标签 <small>用逗号或顿号分隔</small></span>
              <input
                value={moodText}
                onChange={(event) => setMoodText(event.target.value)}
                placeholder="克制、期待、松弛、暮色余韵"
              />
            </label>
            <label className="pp-field">
              <span>色彩计划 <small>HEX 色值，用逗号分隔</small></span>
              <input
                value={paletteText}
                onChange={(event) => setPaletteText(event.target.value)}
                placeholder="#E4D9C4, #8E9B8C, #C97854"
              />
            </label>
          </div>
          {palettePreview.length > 0 && (
            <div className="pp-palette">
              {palettePreview.map((color, index) => (
                <span
                  key={`${color}-${index}`}
                  style={{ background: color }}
                  title={color}
                />
              ))}
            </div>
          )}
        </div>

        <footer className="pp-modal-foot">
          <span className="pp-hint">保存后写入本机缓存，并自动同步到服务器。</span>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="pp-button is-primary" disabled={!title.trim()}>
              保存项目设定
            </button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default ProjectSettingsModal;
