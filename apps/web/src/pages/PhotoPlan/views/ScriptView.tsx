import React, { useMemo, useState } from 'react';
import { getCurrentSeason } from '@/common/planConditions';
import { getShotActionLabel } from '../actionLibrary';
import type { ProjectDoc, Role, Scene, Shot } from '../types';
import AssetImage from '../components/AssetImage';
import PoseGlyph from '../components/PoseGlyph';

interface Props {
  project: ProjectDoc;
  editable: boolean;
  permission: 'owner' | 'read' | 'collaborate';
  onEditProject: () => void;
  onAddRole: () => void;
  onEditRole: (role: Role) => void;
  onAddScene: () => void;
  onEditScene: (scene: Scene) => void;
  onAddShot: (sceneId: string) => void;
  onEditShot: (shot: Shot) => void;
  onPatchShot: (shotId: string, patch: Partial<Shot>) => void;
  onMoveShot: (shotId: string, sceneId: string, beforeShotId?: string) => void;
}

const ScriptView: React.FC<Props> = ({
  project,
  editable,
  onEditProject,
  onAddRole,
  onEditRole,
  onAddScene,
  onEditScene,
  onAddShot,
  onEditShot,
  onPatchShot,
  onMoveShot,
}) => {
  const [draggingId, setDraggingId] = useState('');
  const shotById = useMemo(
    () => new Map(project.shots.map((shot) => [shot.id, shot])),
    [project.shots]
  );
  const roleById = useMemo(
    () => new Map(project.roles.map((role) => [role.id, role])),
    [project.roles]
  );
  const flatIndexById = useMemo(
    () => new Map(project.shots.map((shot, index) => [shot.id, index + 1])),
    [project.shots]
  );
  const totalPlanned = project.shots.reduce((sum, shot) => sum + shot.count, 0);
  const totalDone = project.shots.reduce((sum, shot) => sum + shot.doneCount, 0);
  const progress = totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0;
  const scenesWithShots = project.scenes.map((scene, sceneIndex) => {
    const fromIds = scene.shotIds
      .map((id) => shotById.get(id))
      .filter((shot): shot is Shot => Boolean(shot && shot.sceneId === scene.id));
    const shots = fromIds.length
      ? fromIds
      : project.shots.filter((shot) => shot.sceneId === scene.id);
    return { scene, sceneIndex, shots };
  });

  const moveWithinScene = (sceneId: string, sceneShots: Shot[], index: number, direction: -1 | 1) => {
    const shot = sceneShots[index];
    if (!shot) return;
    if (direction === -1) {
      const previous = sceneShots[index - 1];
      if (previous) onMoveShot(shot.id, sceneId, previous.id);
      return;
    }
    const afterNext = sceneShots[index + 2];
    onMoveShot(shot.id, sceneId, afterNext?.id);
  };

  return (
    <div className="pp-script-view">
      <section className="pp-script-hero">
        <div className="pp-script-hero__main">
          <div className="pp-script-hero__kicker">
            <span className="pp-eyebrow">SCREENPLAY / 拍摄剧本</span>
            {editable && (
              <button
                type="button"
                className="pp-button is-small pp-edit-project-button"
                onClick={onEditProject}
              >
                编辑项目主题与风格
              </button>
            )}
          </div>
          <h1>{project.title}</h1>
          <p className="pp-script-premise">{project.storyPremise}</p>
          <div className="pp-meta-chips">
            {project.mood.map((mood) => (
              <span key={mood} className="pp-chip">{mood}</span>
            ))}
            <span className="pp-chip is-line">{project.theme || '故事感纪实'}</span>
            <span className="pp-chip is-line">{project.duration || '时长待定'}</span>
            <span className="pp-chip is-line">
              {project.season || getCurrentSeason()}
            </span>
            {project.weather && (
              <span className="pp-chip is-line">{project.weather}</span>
            )}
            {project.timePeriod && (
              <span className="pp-chip is-line">{project.timePeriod}</span>
            )}
          </div>
        </div>
        <div className="pp-script-hero__aside">
          <div className="pp-hero-stat">
            <span>PLANNED</span>
            <strong>{totalDone}<small> / {totalPlanned}</small></strong>
            <p>已拍 / 计划张数</p>
          </div>
          <div className="pp-hero-progress" aria-label={`拍摄进度 ${progress}%`}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="pp-hero-stat-row">
            <div><strong>{project.roles.length}</strong><span>角色</span></div>
            <div><strong>{project.scenes.length}</strong><span>场景</span></div>
            <div><strong>{project.shots.length}</strong><span>镜头</span></div>
          </div>
        </div>
        <div className="pp-light-plan">
          <span className="pp-eyebrow">LIGHT PLAN / 光线计划</span>
          <p>{project.lightPlan || '根据现场光线调整曝光与白平衡，优先保证人物情绪和轮廓层次。'}</p>
          <div className="pp-palette" aria-label="色彩计划">
            {(project.colorPalette.length
              ? project.colorPalette
              : ['#E4D9C4', '#8E9B8C', '#C97854', '#22272B']
            ).map((color, index) => (
              <span key={`${color}-${index}`} style={{ background: color }} title={color} />
            ))}
          </div>
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div>
            <span className="pp-eyebrow">01 / CAST</span>
            <h2>角色卡</h2>
          </div>
          <div className="pp-section-heading__right">
            <p>情绪节拍先于动作，所有镜头都从角色此刻的状态出发。</p>
            {editable && (
              <button type="button" className="pp-button is-small" onClick={onAddRole}>
                ＋ 添加角色
              </button>
            )}
          </div>
        </div>
        <div className="pp-role-grid">
          {project.roles.map((role, index) => (
            <article className="pp-role-card" key={role.id}>
              <header>
                <span className="pp-role-index">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{role.name}</h3>
                  <p>{role.identity || '角色身份待补充'}</p>
                </div>
                {editable && (
                  <button
                    type="button"
                    className="pp-role-edit-button"
                    onClick={() => onEditRole(role)}
                  >
                    编辑
                  </button>
                )}
              </header>
              <div className="pp-role-arc">
                <span>人物弧线</span>
                <p>{role.arc || '在故事推进中逐渐放下防备，留下真实情绪。'}</p>
              </div>
              <dl className="pp-role-details">
                <div>
                  <dt>性别</dt>
                  <dd>{role.gender || '未指定'}</dd>
                </div>
                <div>
                  <dt>服装</dt>
                  <dd>{role.wardrobe.length ? role.wardrobe.join(' · ') : '以低饱和、有材质的日常服装为主'}</dd>
                </div>
                <div>
                  <dt>道具</dt>
                  <dd>{role.props.length ? role.props.join(' · ') : '选择一件与故事有关的小物'}</dd>
                </div>
              </dl>
              <div className="pp-emotion-line">
                <span>情绪节拍</span>
                <div>
                  {role.emotionBeats.length ? role.emotionBeats.map((beat, beatIndex) => (
                    <span key={`${beat}-${beatIndex}`}>
                      <i>{beatIndex + 1}</i>
                      {beat}
                    </span>
                  )) : <span><i>1</i>自然进入状态</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div>
            <span className="pp-eyebrow">02 / SCENE SEQUENCE</span>
            <h2>场景序列</h2>
          </div>
          <div className="pp-section-heading__right">
            <p>按照时间与光线推进故事，每个场景承担一个明确的情绪节拍。</p>
            {editable && (
              <button type="button" className="pp-button is-small" onClick={onAddScene}>
                ＋ 添加场景
              </button>
            )}
          </div>
        </div>
        <div className="pp-scene-timeline">
          {scenesWithShots.map(({ scene, sceneIndex, shots }) => {
            const planned = shots.reduce((sum, shot) => sum + shot.count, 0);
            return (
              <div
                key={scene.id}
                className={`pp-scene-node-wrap ${editable ? 'has-edit' : ''}`}
              >
                <a href={`#pp-scene-${scene.id}`} className="pp-scene-node">
                  <span className="pp-scene-node__index">{String(sceneIndex + 1).padStart(2, '0')}</span>
                  <div className="pp-scene-node__line" />
                  <div className="pp-scene-node__copy">
                    <span className="pp-mono">{scene.time || `场景 ${sceneIndex + 1}`}</span>
                    <h3>{scene.name}</h3>
                    <p>{scene.location}</p>
                    <small>
                      {scene.light}
                      {scene.weather ? ` · ${scene.weather}` : ''}
                    </small>
                  </div>
                  <div className="pp-scene-node__count">
                    <strong>{shots.length}</strong>
                    <span>镜头 · {planned} 张</span>
                  </div>
                </a>
                {editable && (
                  <button
                    type="button"
                    className="pp-scene-edit-button"
                    onClick={() => onEditScene(scene)}
                  >
                    编辑场景
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="pp-script-section">
        <div className="pp-section-heading">
          <div>
            <span className="pp-eyebrow">03 / SHOT LIST</span>
            <h2>镜头清单</h2>
          </div>
          <p>
            {editable
              ? '拖拽镜头或使用上下箭头调整顺序；点击编辑可修改角色、场景、动作、拍摄角度、焦段与张数。'
              : '当前为只读视图，所有镜头与现场状态仅可查看。'}
          </p>
        </div>

        <div className="pp-shot-groups">
          {scenesWithShots.map(({ scene, sceneIndex, shots }) => (
            <section
              key={scene.id}
              id={`pp-scene-${scene.id}`}
              className="pp-shot-group"
              onDragOver={(event) => {
                if (editable) event.preventDefault();
              }}
              onDrop={(event) => {
                if (!editable || !draggingId) return;
                event.preventDefault();
                onMoveShot(draggingId, scene.id);
                setDraggingId('');
              }}
            >
              <header className="pp-shot-group__head">
                <div className="pp-shot-group__title">
                  <span className="pp-mono">SCENE {String(sceneIndex + 1).padStart(2, '0')}</span>
                  <h3>{scene.name}</h3>
                  <p>{scene.location} · {scene.time} · {scene.weather}</p>
                </div>
                <div className="pp-shot-group__beat">
                  <span>故事节拍</span>
                  <p>{scene.storyBeat}</p>
                </div>
                <div className="pp-shot-group__light">
                  <span>光线</span>
                  <p>{scene.light}</p>
                </div>
                {editable && (
                  <div className="pp-shot-group__actions">
                    <button
                      type="button"
                      className="pp-button is-small"
                      onClick={() => onEditScene(scene)}
                    >
                      编辑场景
                    </button>
                    <button
                      type="button"
                      className="pp-button is-small"
                      onClick={() => onAddShot(scene.id)}
                    >
                      ＋ 添加镜头
                    </button>
                  </div>
                )}
              </header>

              {shots.length === 0 ? (
                <div className="pp-empty-inline">
                  <p>这个场景还没有镜头。</p>
                  {editable && (
                    <button type="button" className="pp-button is-small is-primary" onClick={() => onAddShot(scene.id)}>
                      添加第一个镜头
                    </button>
                  )}
                </div>
              ) : (
                <div className="pp-shot-list">
                  {shots.map((shot, index) => {
                    const role = roleById.get(shot.roleId);
                    const asset = shot.referenceAssetId
                      ? project.assets[shot.referenceAssetId]
                      : undefined;
                    return (
                      <article
                        key={shot.id}
                        className={`pp-shot-row ${draggingId === shot.id ? 'is-dragging' : ''} ${shot.checked ? 'is-done' : ''}`}
                        draggable={editable}
                        onDragStart={(event) => {
                          if (!editable) return;
                          setDraggingId(shot.id);
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', shot.id);
                        }}
                        onDragEnd={() => setDraggingId('')}
                        onDragOver={(event) => {
                          if (editable && draggingId) event.preventDefault();
                        }}
                        onDrop={(event) => {
                          if (!editable || !draggingId) return;
                          event.preventDefault();
                          event.stopPropagation();
                          if (draggingId !== shot.id) {
                            onMoveShot(draggingId, scene.id, shot.id);
                          }
                          setDraggingId('');
                        }}
                      >
                        <div className="pp-shot-order">
                          {editable && <span className="pp-drag-handle" aria-hidden="true">⋮⋮</span>}
                          <strong>#{String(flatIndexById.get(shot.id) || index + 1).padStart(2, '0')}</strong>
                        </div>
                        <div className="pp-shot-thumb">
                          <AssetImage
                            src={asset?.thumbUrl || asset?.url}
                            alt={`${getShotActionLabel(shot)} 参考图`}
                            fallback={<PoseGlyph pose={shot.pose} shotSize={shot.shotSize} compact />}
                          />
                        </div>
                        <div className="pp-shot-spec">
                          <div className="pp-shot-spec__primary">
                            <span className="pp-shot-size">{shot.shotSize}</span>
                            <span className="pp-mono">{shot.focalLength}mm</span>
                            <span>{shot.angle}</span>
                            <span className="pp-shot-count">×{shot.count}</span>
                          </div>
                          <div className="pp-shot-pose">
                            <strong>{getShotActionLabel(shot)}</strong>
                            <p>{shot.action}</p>
                          </div>
                          <div className="pp-shot-note">
                            <span>构图 / 引导</span>
                            <p>{shot.note || '保持自然状态，预留视线方向空间。'}</p>
                          </div>
                        </div>
                        <div className="pp-shot-meta">
                          <span className="pp-role-pill">{role?.name || '未绑定角色'}</span>
                          <span className="pp-emotion-pill">{shot.emotion}</span>
                          {shot.checked && <span className="pp-done-pill">已完成</span>}
                        </div>
                        {editable ? (
                          <div className="pp-shot-controls">
                            <div className="pp-mini-order">
                              <button
                                type="button"
                                disabled={index === 0}
                                aria-label="上移镜头"
                                onClick={() => moveWithinScene(scene.id, shots, index, -1)}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={index === shots.length - 1}
                                aria-label="下移镜头"
                                onClick={() => moveWithinScene(scene.id, shots, index, 1)}
                              >
                                ↓
                              </button>
                            </div>
                            <div className="pp-count-quick">
                              <button
                                type="button"
                                aria-label="减少张数"
                                disabled={shot.count <= 2}
                                onClick={() =>
                                  onPatchShot(shot.id, {
                                    count: shot.count - 1,
                                    doneCount: Math.min(shot.doneCount, shot.count - 1),
                                  })
                                }
                              >
                                −
                              </button>
                              <span>×{shot.count}</span>
                              <button
                                type="button"
                                aria-label="增加张数"
                                disabled={shot.count >= 5}
                                onClick={() => onPatchShot(shot.id, { count: shot.count + 1 })}
                              >
                                +
                              </button>
                            </div>
                            <label className="pp-done-toggle" title="标记镜头完成">
                              <input
                                type="checkbox"
                                checked={shot.checked}
                                onChange={(event) =>
                                  onPatchShot(shot.id, { checked: event.target.checked })
                                }
                              />
                              <span>完成</span>
                            </label>
                            <button
                              type="button"
                              className="pp-button is-small"
                              onClick={() => onEditShot(shot)}
                            >
                              编辑
                            </button>
                          </div>
                        ) : (
                          <div className="pp-shot-controls is-readonly">
                            <span className="pp-mono">{shot.doneCount}/{shot.count} 已拍</span>
                          </div>
                        )}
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

export default ScriptView;
