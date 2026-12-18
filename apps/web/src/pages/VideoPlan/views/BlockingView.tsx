import React, { useMemo } from 'react';
import BlockingDiagram from '../components/BlockingDiagram';
import type { ProjectDoc, Shot } from '../types';

interface Props {
  project: ProjectDoc;
  onEditShot?: (shot: Shot) => void;
}

const BlockingView: React.FC<Props> = ({ project, onEditShot }) => {
  const roleMap = useMemo(() => new Map(project.roles.map((role) => [role.id, role])), [project.roles]);
  return (
    <div className="pp-board-view vp-blocking-view">
      <header className="pp-board-head">
        <div>
          <span className="pp-eyebrow">CAMERA &amp; BLOCKING / 机位站位图</span>
          <h1>{project.title}</h1>
          <p>每个镜头用俯视图标出摄影机位置、视野范围、人物站位、面向和走位；点击编辑可精确调整坐标。</p>
        </div>
        <div className="pp-board-head__meta"><span className="pp-mono">{project.shots.length} SETUPS</span><span className="pp-mono">{project.aspectRatio}</span></div>
      </header>

      {project.scenes.map((scene, sceneIndex) => {
        const shots = project.shots.filter((shot) => shot.sceneId === scene.id);
        return (
          <section className="vp-blocking-scene" key={scene.id}>
            <header className="vp-blocking-scene__head">
              <div><span className="pp-mono">SCENE {String(sceneIndex + 1).padStart(2, '0')} · {scene.durationSec}s</span><h2>{scene.name}</h2><p>{scene.intExt} · {scene.location} · {scene.time} · {scene.atmosphere}</p></div>
              <p>{scene.actionSummary || scene.storyBeat}</p>
            </header>
            {shots.length === 0 ? <div className="pp-empty-inline"><p>此场景暂无镜头</p></div> : (
              <div className="vp-blocking-grid">
                {shots.map((shot) => {
                  const indexInProject = project.shots.findIndex((item) => item.id === shot.id) + 1;
                  return (
                    <article key={shot.id} className="vp-blocking-card">
                      <div className="vp-blocking-card__diagram">
                        <BlockingDiagram blocking={shot.blocking} roles={project.roles} label={`${shot.title} 机位站位图`} />
                        <span className="vp-blocking-card__index">#{String(indexInProject).padStart(2, '0')}</span>
                        <span className="vp-blocking-card__duration">{shot.durationSec}s</span>
                        {onEditShot && <button type="button" className="pp-board-edit" onClick={() => onEditShot(shot)}>编辑机位</button>}
                      </div>
                      <div className="vp-blocking-card__body">
                        <div className="vp-blocking-card__title">
                          <div><h3>{shot.title}</h3><p>{shot.shotSize} · {shot.focalLength}mm · {shot.cameraAngle} · {shot.cameraMovement}</p></div>
                          <span className="vp-expression-badge">{shot.expression}</span>
                        </div>
                        <div className="vp-blocking-card__camera">
                          <span className="pp-eyebrow">CAMERA</span>
                          <p>{shot.cameraPosition}</p>
                          <div className="pp-mono">CAM ({shot.blocking.cameraX},{shot.blocking.cameraY}) 朝{shot.blocking.cameraFacing} · FOV {shot.blocking.fov}°</div>
                        </div>
                        <div className="vp-blocking-subjects">
                          {shot.blocking.subjects.map((subject) => (
                            <div key={subject.roleId}>
                              <span><b>{roleMap.get(subject.roleId)?.name || subject.roleId}</b><i>({subject.x},{subject.y}) 朝{subject.facing}</i></span>
                              <p>{subject.movement || '原地站位'}</p>
                            </div>
                          ))}
                        </div>
                        <div className="vp-blocking-card__acting">
                          <p><span>动作</span>{shot.action}</p>
                          <p><span>表情</span>{shot.expressionCue}</p>
                        </div>
                        {shot.dialogue.length > 0 && (
                          <div className="vp-blocking-dialogue">
                            {shot.dialogue.map((line) => (
                              <p key={line.id}><b>{roleMap.get(line.roleId)?.name || '角色'}</b>“{line.text}”<em>{line.emotion} · {line.delivery}</em></p>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default BlockingView;
