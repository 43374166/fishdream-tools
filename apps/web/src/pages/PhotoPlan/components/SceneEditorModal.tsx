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
  onDelete: (sceneId: string) => void;
}

function newSceneId(): string {
  return `scene_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const SceneEditorModal: React.FC<Props> = ({
  visible,
  mode,
  scene,
  canDelete,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [time, setTime] = useState('');
  const [weather, setWeather] = useState('');
  const [light, setLight] = useState('');
  const [storyBeat, setStoryBeat] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(scene?.name || '');
    setLocation(scene?.location || '');
    setTime(scene?.time || '');
    setWeather(scene?.weather || '');
    setLight(scene?.light || '');
    setStoryBeat(scene?.storyBeat || '');
    setConfirmDelete(false);
  }, [visible, scene]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onSubmit({
      id: scene?.id || newSceneId(),
      name: cleanName,
      location: location.trim(),
      time: time.trim(),
      weather: weather.trim(),
      light: light.trim(),
      storyBeat: storyBeat.trim(),
      shotIds: scene?.shotIds || [],
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form
        className="pp-entity-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-scene-modal-title"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">SCENE EDITOR / 场景</span>
            <h2 id="pp-scene-modal-title">{mode === 'add' ? '新增场景' : '编辑场景'}</h2>
            <p>地点、时间、天气、光线与故事节拍都可以完全自定义。</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field">
              <span>场景名称</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder="例如：长廊等待"
                required
                autoFocus
              />
            </label>
            <label className="pp-field">
              <span>具体地点</span>
              <input
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                maxLength={120}
                placeholder="例如：教学楼三层长廊"
              />
            </label>
          </div>

          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field">
              <span>拍摄时间</span>
              <input
                value={time}
                onChange={(event) => setTime(event.target.value)}
                maxLength={80}
                placeholder="例如：下午 16:00–16:40"
              />
            </label>
            <label className="pp-field">
              <span>天气 / 空气感</span>
              <input
                value={weather}
                onChange={(event) => setWeather(event.target.value)}
                maxLength={80}
                placeholder="例如：晴间薄云，微风"
              />
            </label>
          </div>

          <label className="pp-field">
            <span>光线</span>
            <textarea
              rows={2}
              value={light}
              onChange={(event) => setLight(event.target.value)}
              maxLength={240}
              placeholder="例如：低角度侧逆光，轮廓光勾出发丝"
            />
          </label>

          <label className="pp-field">
            <span>故事节拍</span>
            <textarea
              rows={3}
              value={storyBeat}
              onChange={(event) => setStoryBeat(event.target.value)}
              maxLength={500}
              placeholder="这个场景里人物情绪发生了什么变化"
            />
          </label>
        </div>

        <footer className="pp-modal-foot">
          <div className="pp-modal-foot__left">
            {mode === 'edit' && canDelete ? (
              confirmDelete ? (
                <>
                  <span>删除后，场景内镜头会移到其他场景。</span>
                  <button
                    type="button"
                    className="pp-text-button is-danger"
                    onClick={() => scene && onDelete(scene.id)}
                  >
                    确认删除
                  </button>
                  <button
                    type="button"
                    className="pp-text-button"
                    onClick={() => setConfirmDelete(false)}
                  >
                    取消
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="pp-text-button is-danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  删除场景
                </button>
              )
            ) : (
              <span className="pp-hint">至少保留一个场景</span>
            )}
          </div>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="pp-button is-primary" disabled={!name.trim()}>
              {mode === 'add' ? '添加场景' : '保存场景修改'}
            </button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default SceneEditorModal;
