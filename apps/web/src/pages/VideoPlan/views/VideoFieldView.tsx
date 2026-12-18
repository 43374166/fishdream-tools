import React, { useMemo, useState } from 'react';
import BlockingDiagram from '../components/BlockingDiagram';
import type { ProjectDoc, Shot } from '../types';

interface Props {
  project: ProjectDoc;
  editable: boolean;
  lightMode: boolean;
  onToggleLightMode: () => void;
  onPatchShot: (id: string, patch: Partial<Shot>) => void;
}

const VideoFieldView: React.FC<Props> = ({ project, editable, lightMode, onToggleLightMode, onPatchShot }) => {
  const [index, setIndex] = useState(0);
  const [whyOpen, setWhyOpen] = useState(false);
  const [blockingOpen, setBlockingOpen] = useState(false);
  const total = project.shots.length;
  const safeIndex = total > 0 ? Math.min(index, total - 1) : 0;
  const shot = project.shots[safeIndex];
  const scene = shot ? project.scenes.find((item) => item.id === shot.sceneId) : null;
  const roleMap = useMemo(() => new Map(project.roles.map((role) => [role.id, role])), [project.roles]);
  const planned = project.shots.reduce((sum, item) => sum + item.plannedTakes, 0);
  const done = project.shots.reduce((sum, item) => sum + item.completedTakes, 0);
  const progress = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;
  const totalShotSeconds = project.shots.reduce((sum, item) => sum + item.durationSec, 0);
  const remainingSec = Math.round(totalShotSeconds * (1 - progress / 100));

  const go = (direction: 1 | -1) => {
    if (total <= 1) return;
    setIndex((current) => (current + direction + total) % total);
    setWhyOpen(false);
    setBlockingOpen(false);
  };

  if (!shot || !scene) {
    return <div className={`pp-field-view ${lightMode ? 'is-light' : ''}`}><div className="pp-field-empty"><span className="pp-eyebrow">VIDEO FIELD MODE</span><h2>还没有可执行的视频镜头</h2><p>返回剧本视图添加镜头后，现场执行视图会自动生成逐镜清单。</p></div></div>;
  }

  const shoot = () => {
    if (!editable || shot.completedTakes >= shot.plannedTakes) return;
    const next = shot.completedTakes + 1;
    onPatchShot(shot.id, { completedTakes: next, checked: next >= shot.plannedTakes ? true : shot.checked });
  };

  return (
    <div className={`pp-field-view vp-field-view ${lightMode ? 'is-light' : ''} ${whyOpen ? 'is-why-open' : ''}`} key={shot.id}>
      <header className="pp-field-top">
        <div className="pp-field-scene"><span className="pp-eyebrow">VIDEO FIELD / 现场执行</span><h1>{scene.name} · {shot.title}</h1><p>{[scene.location, scene.time, scene.weather, shot.cameraPosition].filter(Boolean).join(' · ')}</p></div>
        <div className="pp-field-status"><div><span>预计剩余</span><strong>{Math.floor(remainingSec / 60)}分{remainingSec % 60}秒</strong></div><div><span>进度</span><strong>{done} / {planned} 条</strong></div><button type="button" className="pp-field-theme" onClick={onToggleLightMode}>{lightMode ? '切换深色' : '户外高对比'}</button></div>
      </header>
      <div className="pp-field-progress"><span style={{ width: `${progress}%` }} /></div>

      <main className="pp-field-stage vp-field-stage">
        <div className="vp-field-camera">
          <BlockingDiagram blocking={shot.blocking} roles={project.roles} label="当前机位与站位" />
        </div>
        <div className="pp-field-index pp-mono"><strong>{String(safeIndex + 1).padStart(2, '0')}</strong><span>/ {String(total).padStart(2, '0')}</span></div>
        <div className="pp-field-primary vp-field-primary">
          <div className="pp-field-spec"><span>{shot.durationSec} 秒</span><i>·</i><span>{shot.focalLength}mm</span><i>·</i><span>{shot.cameraAngle}</span><i>·</i><span>{shot.cameraMovement}</span></div>
          <h2>{shot.shotSize}</h2>
          <div className="pp-field-pose"><span>CAMERA / 机位与站位</span><strong>{shot.cameraPosition}</strong><p>{shot.blocking.subjects.map((s) => `${roleMap.get(s.roleId)?.name || s.roleId}（${s.x},${s.y}）朝${s.facing}${s.movement ? `，${s.movement}` : ''}`).join('；')}</p></div>
          <div className="vp-field-acting">
            <div><span>ACTION / 动作</span><p>{shot.action}</p></div>
            <div><span>EXPRESSION / 表情</span><p><b>{shot.expression}</b> · {shot.expressionCue}</p></div>
          </div>
          {shot.dialogue.length > 0 && (
            <div className="vp-field-dialogue">
              <span>DIALOGUE / 台词</span>
              {shot.dialogue.map((line) => <p key={line.id}><b>{roleMap.get(line.roleId)?.name || '角色'}：</b>“{line.text}” <em>{line.emotion} · {line.delivery}</em></p>)}
            </div>
          )}
        </div>
        <button type="button" className={`pp-field-why-toggle ${whyOpen ? 'is-open' : ''}`} onClick={() => setWhyOpen((v) => !v)}>{whyOpen ? '收起调度说明' : '为什么这样拍'} <span>{whyOpen ? '−' : '+'}</span></button>
        {whyOpen && (
          <section className="pp-field-why vp-field-why">
            <div><span>声音</span><p>{shot.sound || '对白清晰，环境声铺底。'}</p></div>
            <div><span>光线</span><p>{shot.lighting || '保持人物与背景分离。'}</p></div>
            <div><span>构图与调度注意</span><p>{shot.note || scene.actionSummary}</p></div>
          </section>
        )}
      </main>

      <footer className="pp-field-actions">
        <button type="button" className="pp-field-nav" onClick={() => go(-1)} disabled={total <= 1}>← 上一镜</button>
        {editable ? (
          <button type="button" className="pp-field-main-button" onClick={shoot} disabled={shot.completedTakes >= shot.plannedTakes}>{shot.completedTakes >= shot.plannedTakes ? '本镜已拍满' : '拍完一条 +1'}<small>{shot.completedTakes} / {shot.plannedTakes}</small></button>
        ) : <div className="pp-field-readonly-badge">只读浏览</div>}
        <div className="pp-field-secondary-actions"><button type="button" onClick={() => setBlockingOpen(true)}>看机位</button><button type="button" onClick={() => go(1)} disabled={total <= 1}>{editable ? '跳过 →' : '下一镜 →'}</button></div>
        {editable && <label className="pp-field-check"><input type="checkbox" checked={shot.checked} onChange={(e) => onPatchShot(shot.id, { checked: e.target.checked })} /><span>勾选完成</span></label>}
      </footer>

      {blockingOpen && (
        <div className="pp-field-reference-backdrop" onMouseDown={() => setBlockingOpen(false)}>
          <section className="pp-field-reference vp-blocking-modal" onMouseDown={(e) => e.stopPropagation()}>
            <header><div><span className="pp-eyebrow">CAMERA &amp; BLOCKING / 机位站位</span><h3>{shot.title}</h3></div><button type="button" className="pp-icon-button" onClick={() => setBlockingOpen(false)}>×</button></header>
            <div className="vp-blocking-modal__diagram"><BlockingDiagram blocking={shot.blocking} roles={project.roles} /></div>
            <div className="pp-field-reference__copy"><strong>{shot.shotSize} · {shot.focalLength}mm · {shot.cameraAngle} · {shot.cameraMovement}</strong><p>{shot.cameraPosition}</p><div className="pp-mono">CAM ({shot.blocking.cameraX},{shot.blocking.cameraY}) 朝{shot.blocking.cameraFacing} · FOV {shot.blocking.fov}° · {shot.durationSec}s · {shot.plannedTakes}条</div></div>
          </section>
        </div>
      )}
    </div>
  );
};

export default VideoFieldView;
