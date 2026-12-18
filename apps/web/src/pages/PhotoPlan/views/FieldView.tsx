import React, { useEffect, useMemo, useState } from 'react';
import { getAction, getShotActionLabel } from '../actionLibrary';
import type { ProjectDoc, Shot } from '../types';
import AssetImage from '../components/AssetImage';
import PoseGlyph from '../components/PoseGlyph';

interface Props {
  project: ProjectDoc;
  editable: boolean;
  lightMode: boolean;
  onToggleLightMode: () => void;
  onPatchShot: (shotId: string, patch: Partial<Shot>) => void;
}

function parseDurationMinutes(value: string): number {
  const text = String(value || '').toLowerCase();
  const hourMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|h)/);
  const minuteMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:分钟|min)/);
  let minutes = 0;
  if (hourMatch) minutes += Number(hourMatch[1]) * 60;
  if (minuteMatch) minutes += Number(minuteMatch[1]);
  return minutes > 0 ? minutes : 120;
}

function formatRemaining(minutes: number): string {
  if (minutes <= 0) return '接近完成';
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} 分钟`;
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins ? `${hours} 小时 ${mins} 分` : `${hours} 小时`;
}

const FieldView: React.FC<Props> = ({
  project,
  editable,
  lightMode,
  onToggleLightMode,
  onPatchShot,
}) => {
  const [index, setIndex] = useState(0);
  const [whyOpen, setWhyOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const total = project.shots.length;
  const safeIndex = total > 0 ? Math.min(index, total - 1) : 0;
  const shot = project.shots[safeIndex];
  const scene = shot ? project.scenes.find((item) => item.id === shot.sceneId) : undefined;
  const role = shot ? project.roles.find((item) => item.id === shot.roleId) : undefined;
  const action = shot ? getAction(shot.pose) : undefined;
  const actionLabel = shot ? getShotActionLabel(shot) : '';
  const asset = shot?.referenceAssetId ? project.assets[shot.referenceAssetId] : undefined;

  const planned = useMemo(
    () => project.shots.reduce((sum, item) => sum + item.count, 0),
    [project.shots]
  );
  const done = useMemo(
    () => project.shots.reduce((sum, item) => sum + item.doneCount, 0),
    [project.shots]
  );
  const progress = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;
  const remainingMinutes = parseDurationMinutes(project.duration) * (1 - progress / 100);

  useEffect(() => {
    if (index >= total && total > 0) setIndex(total - 1);
  }, [index, total]);

  const go = (nextDirection: 'next' | 'prev') => {
    if (total <= 1) return;
    setDirection(nextDirection);
    setIndex((current) =>
      nextDirection === 'next'
        ? (current + 1) % total
        : (current - 1 + total) % total
    );
    setWhyOpen(false);
  };

  if (!shot || !scene) {
    return (
      <div className={`pp-field-view ${lightMode ? 'is-light' : ''}`}>
        <div className="pp-field-empty">
          <span className="pp-eyebrow">FIELD MODE</span>
          <h2>还没有可执行的镜头</h2>
          <p>返回剧本视图添加镜头后，现场视图会自动生成逐镜拍摄清单。</p>
        </div>
      </div>
    );
  }

  const shoot = () => {
    if (!editable || shot.doneCount >= shot.count) return;
    const nextDone = shot.doneCount + 1;
    onPatchShot(shot.id, {
      doneCount: nextDone,
      checked: nextDone >= shot.count ? true : shot.checked,
    });
  };

  return (
    <div
      className={`pp-field-view ${lightMode ? 'is-light' : ''} ${whyOpen ? 'is-why-open' : ''}`}
      key={shot.id}
    >
      <header className="pp-field-top">
        <div className="pp-field-scene">
          <span className="pp-eyebrow">FIELD / 现场执行</span>
          <h1>{scene.name}</h1>
          <p>{[scene.location, scene.time, scene.weather, scene.light].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="pp-field-status">
          <div>
            <span>剩余时间</span>
            <strong>{formatRemaining(remainingMinutes)}</strong>
          </div>
          <div>
            <span>进度</span>
            <strong>{done} / {planned}</strong>
          </div>
          <button
            type="button"
            className="pp-field-theme"
            onClick={onToggleLightMode}
          >
            {lightMode ? '切换深色' : '户外高对比'}
          </button>
        </div>
      </header>
      <div className="pp-field-progress" aria-label={`总进度 ${progress}%`}>
        <span style={{ width: `${progress}%` }} />
      </div>

      <main className={`pp-field-stage pp-field-enter-${direction}`}>
        <div className="pp-field-backdrop" aria-hidden="true">
          <PoseGlyph pose={shot.pose} shotSize={shot.shotSize} />
        </div>
        <div className="pp-field-index pp-mono">
          <strong>{String(safeIndex + 1).padStart(2, '0')}</strong>
          <span>/ {String(total).padStart(2, '0')}</span>
        </div>

        <div className="pp-field-primary">
          <div className="pp-field-spec pp-mono">
            <span>{shot.focalLength}mm</span>
            <i>·</i>
            <span>{shot.angle}</span>
            <i>·</i>
            <span>×{shot.count}</span>
          </div>
          <h2>{shot.shotSize}</h2>
          <div className="pp-field-pose">
            <span>POSE / 姿势</span>
            <strong>{actionLabel}</strong>
            <p>{shot.action || action?.keyPoints}</p>
          </div>
          <div className="pp-field-tags">
            <span>{role ? `${role.name}${role.gender ? ` · ${role.gender}` : ''}` : '角色'}</span>
            <span>{shot.emotion}</span>
            {shot.checked && <span className="is-complete">已完成</span>}
          </div>
        </div>

        <div className="pp-field-counter">
          <span>本镜已拍</span>
          <strong>{shot.doneCount}<small> / {shot.count}</small></strong>
          <div className="pp-field-dots">
            {Array.from({ length: shot.count }, (_, dotIndex) => (
              <i key={dotIndex} className={dotIndex < shot.doneCount ? 'is-on' : ''} />
            ))}
          </div>
        </div>

        <button
          type="button"
          className={`pp-field-why-toggle ${whyOpen ? 'is-open' : ''}`}
          onClick={() => setWhyOpen((value) => !value)}
          aria-expanded={whyOpen}
        >
          {whyOpen ? '收起' : '为什么拍这个'} <span>{whyOpen ? '−' : '+'}</span>
        </button>

        {whyOpen && (
          <section className="pp-field-why">
            <div>
              <span>情绪</span>
              <p>{shot.emotion}</p>
            </div>
            <div>
              <span>故事节拍</span>
              <p>{scene.storyBeat}</p>
            </div>
            <div>
              <span>构图注意</span>
              <p>{shot.note || action?.keyPoints || '为人物视线方向留出空间，保持自然动作。'}</p>
            </div>
          </section>
        )}
      </main>

      <footer className="pp-field-actions">
        <button type="button" className="pp-field-nav" onClick={() => go('prev')} disabled={total <= 1}>
          ← 上一镜
        </button>
        {editable ? (
          <button
            type="button"
            className="pp-field-main-button"
            onClick={shoot}
            disabled={shot.doneCount >= shot.count}
          >
            {shot.doneCount >= shot.count ? '本镜已拍满' : '拍完 +1'}
            <small>{shot.doneCount} / {shot.count}</small>
          </button>
        ) : (
          <div className="pp-field-readonly-badge">只读浏览</div>
        )}
        <div className="pp-field-secondary-actions">
          <button type="button" onClick={() => setReferenceOpen(true)}>
            看参考
          </button>
          <button type="button" onClick={() => go('next')} disabled={total <= 1}>
            {editable ? '跳过 →' : '下一镜 →'}
          </button>
        </div>
        {editable && (
          <label className="pp-field-check">
            <input
              type="checkbox"
              checked={shot.checked}
              onChange={(event) => onPatchShot(shot.id, { checked: event.target.checked })}
            />
            <span>勾选完成</span>
          </label>
        )}
      </footer>

      {referenceOpen && (
        <div className="pp-field-reference-backdrop" onMouseDown={() => setReferenceOpen(false)}>
          <section
            className="pp-field-reference"
            role="dialog"
            aria-modal="true"
            aria-label="镜头参考"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="pp-eyebrow">REFERENCE / 参考</span>
                <h3>{shot.shotSize} · {actionLabel}</h3>
              </div>
              <button type="button" className="pp-icon-button" onClick={() => setReferenceOpen(false)}>×</button>
            </header>
            <div className="pp-field-reference__visual">
              <AssetImage
                src={asset?.url || asset?.thumbUrl}
                alt="镜头参考图"
                fallback={<PoseGlyph pose={shot.pose} shotSize={shot.shotSize} />}
              />
            </div>
            <div className="pp-field-reference__copy">
              <strong>{actionLabel}</strong>
              <p>{shot.action || action?.keyPoints}</p>
              <div className="pp-mono">{shot.focalLength}mm · {shot.shotSize} · {shot.angle} · ×{shot.count}</div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default FieldView;
