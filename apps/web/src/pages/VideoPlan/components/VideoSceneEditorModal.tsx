import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Scene } from '../types';

interface Props {
  visible: boolean;
  mode: 'add' | 'edit';
  scene: Scene | null;
  canDelete: boolean;
  onClose: () => void;
  onSubmit: (scene: Scene) => void;
  onDelete: (id: string) => void;
}

const VideoSceneEditorModal: React.FC<Props> = ({ visible, mode, scene, canDelete, onClose, onSubmit, onDelete }) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [time, setTime] = useState('');
  const [weather, setWeather] = useState('');
  const [intExt, setIntExt] = useState('外景');
  const [atmosphere, setAtmosphere] = useState('');
  const [storyBeat, setStoryBeat] = useState('');
  const [actionSummary, setActionSummary] = useState('');
  const [durationSec, setDurationSec] = useState(10);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(scene?.name || '');
    setLocation(scene?.location || '');
    setTime(scene?.time || '');
    setWeather(scene?.weather || '');
    setIntExt(scene?.intExt || '外景');
    setAtmosphere(scene?.atmosphere || '');
    setStoryBeat(scene?.storyBeat || '');
    setActionSummary(scene?.actionSummary || '');
    setDurationSec(scene?.durationSec || 10);
    setConfirmDelete(false);
  }, [visible, scene]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      id: scene?.id || `scene_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(), location: location.trim(), time: time.trim(), weather: weather.trim(),
      intExt: intExt.trim() || '外景', atmosphere: atmosphere.trim(), storyBeat: storyBeat.trim(),
      actionSummary: actionSummary.trim(), durationSec: Math.max(1, Math.min(300, Number(durationSec) || 1)),
      shotIds: scene?.shotIds || [],
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="pp-entity-modal" role="dialog" aria-modal="true" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <header className="pp-modal-head">
          <div><span className="pp-eyebrow">VIDEO SCENE / 视频场景</span><h2>{mode === 'add' ? '新增视频场景' : '编辑视频场景'}</h2><p>地点、时间、内外景、氛围与动作调度都可以自由修改。</p></div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">×</button>
        </header>
        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field"><span>场景名称</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus /></label>
            <label className="pp-field"><span>具体地点</span><input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={140} /></label>
          </div>
          <div className="pp-form-row pp-form-row--4">
            <label className="pp-field"><span>内外景</span><select value={intExt} onChange={(e) => setIntExt(e.target.value)}><option value="内景">内景</option><option value="外景">外景</option><option value="内外景">内外景</option></select></label>
            <label className="pp-field"><span>时间</span><input value={time} onChange={(e) => setTime(e.target.value)} maxLength={80} /></label>
            <label className="pp-field"><span>天气</span><input value={weather} onChange={(e) => setWeather(e.target.value)} maxLength={80} /></label>
            <label className="pp-field"><span>时长（秒）</span><input type="number" min={1} max={300} value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value))} /></label>
          </div>
          <label className="pp-field"><span>空间氛围</span><input value={atmosphere} onChange={(e) => setAtmosphere(e.target.value)} maxLength={200} /></label>
          <label className="pp-field"><span>故事节拍</span><textarea rows={2} value={storyBeat} onChange={(e) => setStoryBeat(e.target.value)} maxLength={600} /></label>
          <label className="pp-field"><span>动作与调度概括</span><textarea rows={3} value={actionSummary} onChange={(e) => setActionSummary(e.target.value)} maxLength={600} /></label>
        </div>
        <footer className="pp-modal-foot">
          <div className="pp-modal-foot__left">
            {mode === 'edit' && canDelete ? (
              confirmDelete ? (
                <><span>删除后场景内镜头会转到其他场景。</span><button type="button" className="pp-text-button is-danger" onClick={() => scene && onDelete(scene.id)}>确认删除</button><button type="button" className="pp-text-button" onClick={() => setConfirmDelete(false)}>取消</button></>
              ) : <button type="button" className="pp-text-button is-danger" onClick={() => setConfirmDelete(true)}>删除场景</button>
            ) : <span className="pp-hint">至少保留一个场景</span>}
          </div>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>取消</button>
            <button type="submit" className="pp-button is-primary" disabled={!name.trim()}>{mode === 'add' ? '添加场景' : '保存场景修改'}</button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default VideoSceneEditorModal;
