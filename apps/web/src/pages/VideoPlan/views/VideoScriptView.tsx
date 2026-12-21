import React, { useMemo, useState } from 'react';
import { getCurrentSeason } from '@/common/planConditions';
import BlockingDiagram from '../components/BlockingDiagram';
import type { ProjectDoc, Role, Scene, Shot } from '../types';

interface Props {
  project: ProjectDoc;
  editable: boolean;
  onEditProject: () => void;
  onAddRole: () => void;
  onEditRole: (role: Role) => void;
  onAddScene: () => void;
  onEditScene: (scene: Scene) => void;
  onAddShot: (sceneId: string) => void;
  onEditShot: (shot: Shot) => void;
  onPatchShot: (id: string, patch: Partial<Shot>) => void;
  onMoveShot: (id: string, sceneId: string, beforeId?: string) => void;
}

const VideoScriptView: React.FC<Props> = ({
  project, editable, onEditProject, onAddRole, onEditRole, onAddScene, onEditScene,
  onAddShot, onEditShot, onPatchShot, onMoveShot,
}) => {
  const [draggingId, setDraggingId] = useState('');
  const roleMap = useMemo(() => new Map(project.roles.map((r) => [r.id, r])), [project.roles]);
  const sceneGroups = useMemo(
    () => project.scenes.map((scene, sceneIndex) => ({
      scene, sceneIndex, shots: project.shots.filter((shot) => shot.sceneId === scene.id),
    })),
    [project.scenes, project.shots]
  );
  const planned = project.shots.reduce((sum, shot) => sum + shot.plannedTakes, 0);
  const done = project.shots.reduce((sum, shot) => sum + shot.completedTakes, 0);
  const actualDuration = project.shots.reduce((sum, shot) => sum + shot.durationSec, 0);
  const progress = planned > 0 ? Math.round((done / planned) * 100) : 0;

  const move = (sceneId: string, shots: Shot[], index: number, dir: -1 | 1) => {
    const shot = shots[index];
    if (!shot) return;
    if (dir === -1) {
      const prev = shots[index - 1];
      if (prev) onMoveShot(shot.id, sceneId, prev.id);
    } else {
      onMoveShot(shot.id, sceneId, shots[index + 2]?.id);
    }
  };

  return (
    <div className="pp-script-view vp-script-view">
      <section className="pp-script-hero">
        <div className="pp-script-hero__main">
          <div className="pp-script-hero__kicker">
            <span className="pp-eyebrow">VIDEO SCRIPT / 视频剧本与分镜</span>
            {editable && <button type="button" className="pp-button is-small pp-edit-project-button" onClick={onEditProject}>编辑视频主题与设定</button>}
          </div>
          <h1>{project.title}</h1>
          <p className="pp-script-premise">{project.storyPremise}</p>
          <div className="pp-meta-chips">
            {project.mood.map((m) => <span key={m} className="pp-chip">{m}</span>)}
            <span className="pp-chip is-line">{project.videoType}</span>
            <span className="pp-chip is-line">{project.theme || '电影感纪实'}</span>
            <span className="pp-chip is-line">{project.aspectRatio} · {project.totalDurationSec}秒</span>
            <span className="pp-chip is-line">{project.season || getCurrentSeason()}</span>
            {project.weather && <span className="pp-chip is-line">{project.weather}</span>}
            {project.timePeriod && <span className="pp-chip is-line">{project.timePeriod}</span>}
          </div>
        </div>
        <div className="pp-script-hero__aside">
          <div className="pp-hero-stat"><span>SHOOTING PROGRESS</span><strong>{done}<small> / {planned}</small></strong><p>已完成条数 / 计划条数</p></div>
          <div className="pp-hero-progress"><span style={{ width: `${progress}%` }} /></div>
          <div className="pp-hero-stat-row"><div><strong>{project.roles.length}</strong><span>角色</span></div><div><strong>{project.scenes.length}</strong><span>场景</span></div><div><strong>{project.shots.length}</strong><span>镜头</span></div></div>
        </div>
        <div className="pp-light-plan vp-plan-grid">
          <div><span className="pp-eyebrow">LIGHT / 光线</span><p>{project.lightingPlan || '保持人物与背景分离，肤色自然。'}</p></div>
          <div><span className="pp-eyebrow">SOUND / 声音</span><p>{project.soundPlan || '对白清晰，环境声铺底，结尾留白。'}</p></div>
          <div><span className="pp-eyebrow">RUNTIME / 时长</span><p>{actualDuration} 秒镜头合计 · 目标 {project.totalDurationSec} 秒 · {project.aspectRatio}</p><div className="pp-palette">{(project.colorPalette.length ? project.colorPalette : ['#D9CBB4', '#728184', '#D26945', '#1B2228']).map((c, i) => <span key={`${c}-${i}`} style={{ background: c }} title={c} />)}</div></div>
        </div>
        <div className="vp-editing-plan">
          <span className="pp-eyebrow">EDIT / 剪辑思路</span>
          <p>{project.editingPlan || '剪辑思路待补充：可写清开场钩子、镜头节奏、转场方式、声音衔接和结尾处理。'}</p>
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div><span className="pp-eyebrow">01 / CAST</span><h2>视频角色</h2></div>
          <div className="pp-section-heading__right"><p>外形、声音气质和情绪节拍会直接影响 AI 对表情、动作与台词的拆解。</p>{editable && <button type="button" className="pp-button is-small" onClick={onAddRole}>＋ 添加角色</button>}</div>
        </div>
        <div className="pp-role-grid">
          {project.roles.map((role, index) => (
            <article className="pp-role-card" key={role.id}>
              <header>
                <span className="pp-role-index">{String(index + 1).padStart(2, '0')}</span>
                <div><h3>{role.name}</h3><p>{role.identity || '角色身份待补充'}</p></div>
                {editable && <button type="button" className="pp-role-edit-button" onClick={() => onEditRole(role)}>编辑</button>}
              </header>
              <div className="pp-role-arc"><span>人物弧线与声音</span><p>{role.arc || '从犹豫到行动，完成清晰的情绪选择。'}</p>{role.voiceTone && <p className="vp-voice-tone">声音：{role.voiceTone}</p>}</div>
              <dl className="pp-role-details">
                <div><dt>性别</dt><dd>{role.gender || '未指定'}</dd></div>
                <div><dt>外形</dt><dd>{role.appearance || '外形特征待补充'}</dd></div>
                <div><dt>服装</dt><dd>{role.wardrobe.length ? role.wardrobe.join(' · ') : '服装待补充'}</dd></div>
                <div><dt>道具</dt><dd>{role.props.length ? role.props.join(' · ') : '道具待补充'}</dd></div>
              </dl>
              <div className="pp-emotion-line"><span>情绪节拍</span><div>{role.emotionBeats.map((beat, i) => <span key={`${beat}-${i}`}><i>{i + 1}</i>{beat}</span>)}</div></div>
            </article>
          ))}
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div><span className="pp-eyebrow">02 / SCENES</span><h2>场景序列</h2></div>
          <div className="pp-section-heading__right"><p>按时间与动作推进排列，每个场景都有明确故事节拍和预计时长。</p>{editable && <button type="button" className="pp-button is-small" onClick={onAddScene}>＋ 添加场景</button>}</div>
        </div>
        <div className="pp-scene-timeline">
          {sceneGroups.map(({ scene, sceneIndex, shots }) => (
            <div key={scene.id} className={`pp-scene-node-wrap ${editable ? 'has-edit' : ''}`}>
              <a href={`#vp-scene-${scene.id}`} className="pp-scene-node">
                <span className="pp-scene-node__index">{String(sceneIndex + 1).padStart(2, '0')}</span>
                <div className="pp-scene-node__line" />
                <div className="pp-scene-node__copy">
                  <span className="pp-mono">{scene.intExt || '场景'} · {scene.time || '时间待定'} · {scene.weather || project.weather || '天气待定'} · {scene.durationSec}s</span>
                  <h3>{scene.name}</h3><p>{scene.location}</p><small>{scene.storyBeat}</small>
                </div>
                <div className="pp-scene-node__count"><strong>{shots.length}</strong><span>镜头 · {shots.reduce((s, x) => s + x.durationSec, 0)}秒</span></div>
              </a>
              {editable && <button type="button" className="pp-scene-edit-button" onClick={() => onEditScene(scene)}>编辑场景</button>}
            </div>
          ))}
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div><span className="pp-eyebrow">03 / SHOT LIST</span><h2>视频镜头清单</h2></div>
          <p>{editable ? '拖拽或用上下箭头调整顺序；点击编辑可修改机位、站位、台词、表情动作与运镜。' : '当前为只读视图，所有镜头、机位与台词仅可查看。'}</p>
        </div>
        <div className="pp-shot-groups">
          {sceneGroups.map(({ scene, sceneIndex, shots }) => (
            <section key={scene.id} id={`vp-scene-${scene.id}`} className="pp-shot-group" onDragOver={(e) => { if (editable) e.preventDefault(); }} onDrop={(e) => { if (editable && draggingId) { e.preventDefault(); onMoveShot(draggingId, scene.id); setDraggingId(''); } }}>
              <header className="pp-shot-group__head vp-shot-group__head">
                <div className="pp-shot-group__title"><span className="pp-mono">SCENE {String(sceneIndex + 1).padStart(2, '0')} · {scene.durationSec}s</span><h3>{scene.name}</h3><p>{scene.intExt} · {scene.location} · {scene.time} · {scene.weather || project.weather} · {scene.atmosphere}</p></div>
                <div className="pp-shot-group__beat"><span>故事节拍 / 动作调度</span><p>{scene.storyBeat}{scene.actionSummary ? ` · ${scene.actionSummary}` : ''}</p></div>
                {editable && <div className="pp-shot-group__actions"><button type="button" className="pp-button is-small" onClick={() => onEditScene(scene)}>编辑场景</button><button type="button" className="pp-button is-small" onClick={() => onAddShot(scene.id)}>＋ 添加镜头</button></div>}
              </header>
              {shots.length === 0 ? <div className="pp-empty-inline"><p>这个场景还没有镜头。</p>{editable && <button type="button" className="pp-button is-small is-primary" onClick={() => onAddShot(scene.id)}>添加第一个镜头</button>}</div> : (
                <div className="vp-shot-list">
                  {shots.map((shot, index) => {
                    return (
                      <article key={shot.id} className={`vp-shot-card ${draggingId === shot.id ? 'is-dragging' : ''} ${shot.checked ? 'is-done' : ''}`} draggable={editable} onDragStart={(e) => { if (!editable) return; setDraggingId(shot.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDraggingId('')} onDragOver={(e) => { if (editable && draggingId) e.preventDefault(); }} onDrop={(e) => { if (!editable || !draggingId) return; e.preventDefault(); e.stopPropagation(); if (draggingId !== shot.id) onMoveShot(draggingId, scene.id, shot.id); setDraggingId(''); }}>
                        <div className="vp-shot-card__visual">
                          <BlockingDiagram blocking={shot.blocking} roles={project.roles} compact label={`${shot.title} 机位图`} />
                          <span className="vp-shot-number">#{String(project.shots.findIndex((s) => s.id === shot.id) + 1).padStart(2, '0')} · {shot.durationSec}s</span>
                        </div>
                        <div className="vp-shot-card__body">
                          <div className="vp-shot-card__title">
                            <div><span className="pp-eyebrow">{shot.shotSize} · {shot.focalLength}mm · {shot.cameraMovement}</span><h4>{shot.title}</h4></div>
                            <div className="vp-shot-tags"><span>{shot.cameraAngle}</span><span>{shot.expression}</span><span>×{shot.plannedTakes} 条</span></div>
                          </div>
                          <div className="vp-shot-info-grid">
                            <div><span>机位位置</span><p>{shot.cameraPosition}</p></div>
                            <div><span>站位与走位</span><p>{shot.blocking.subjects.map((s) => `${roleMap.get(s.roleId)?.name || s.roleId} (${s.x},${s.y}) 朝${s.facing}${s.movement ? `，${s.movement}` : ''}`).join('；')}</p></div>
                            <div><span>动作与表情</span><p>{shot.action} <em>表情：{shot.expression}，{shot.expressionCue}</em></p></div>
                            <div><span>台词</span>{shot.dialogue.length ? shot.dialogue.map((line) => <p key={line.id} className="vp-dialogue-preview"><b>{roleMap.get(line.roleId)?.name || '角色'}：</b>“{line.text}” <em>{line.emotion} · {line.delivery}</em></p>) : <p className="vp-no-dialogue">无台词</p>}</div>
                          </div>
                          <div className="vp-shot-extra"><span>声音：{shot.sound || '待补充'}</span><span>光线：{shot.lighting || '待补充'}</span>{shot.note && <span>调度：{shot.note}</span>}</div>
                        </div>
                        {editable ? (
                          <div className="vp-shot-card__controls">
                            <div className="pp-mini-order"><button type="button" disabled={index === 0} onClick={() => move(scene.id, shots, index, -1)} aria-label="上移">↑</button><button type="button" disabled={index === shots.length - 1} onClick={() => move(scene.id, shots, index, 1)} aria-label="下移">↓</button></div>
                            <div className="vp-takes-quick"><button type="button" disabled={shot.plannedTakes <= 1} onClick={() => onPatchShot(shot.id, { plannedTakes: shot.plannedTakes - 1, completedTakes: Math.min(shot.completedTakes, shot.plannedTakes - 1) })}>−</button><span>{shot.completedTakes}/{shot.plannedTakes} 条</span><button type="button" disabled={shot.plannedTakes >= 5} onClick={() => onPatchShot(shot.id, { plannedTakes: shot.plannedTakes + 1 })}>+</button></div>
                            <label className="pp-done-toggle"><input type="checkbox" checked={shot.checked} onChange={(e) => onPatchShot(shot.id, { checked: e.target.checked })} /><span>完成</span></label>
                            <button type="button" className="pp-button is-small" onClick={() => onEditShot(shot)}>编辑</button>
                          </div>
                        ) : <div className="vp-shot-card__controls is-readonly"><span className="pp-mono">{shot.completedTakes}/{shot.plannedTakes} 条</span></div>}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      </section>
    </div>
  );
};

export default VideoScriptView;
