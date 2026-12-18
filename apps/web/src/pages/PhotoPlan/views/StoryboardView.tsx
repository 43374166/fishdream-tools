import React, { useMemo } from 'react';
import { getAction, getShotActionLabel } from '../actionLibrary';
import type { ProjectDoc, Shot } from '../types';
import AssetImage from '../components/AssetImage';
import PoseGlyph from '../components/PoseGlyph';

interface Props {
  project: ProjectDoc;
  onEditShot?: (shot: Shot) => void;
}

const StoryboardView: React.FC<Props> = ({ project, onEditShot }) => {
  const roleById = useMemo(
    () => new Map(project.roles.map((role) => [role.id, role])),
    [project.roles]
  );
  const flatIndex = useMemo(
    () => new Map(project.shots.map((shot, index) => [shot.id, index + 1])),
    [project.shots]
  );
  const groups = project.scenes.map((scene, sceneIndex) => ({
    scene,
    sceneIndex,
    shots: project.shots.filter((shot) => shot.sceneId === scene.id),
  }));
  const palette = project.colorPalette.length
    ? project.colorPalette
    : ['#E4D9C4', '#8E9B8C', '#C97854', '#22272B', '#F4F0E8'];

  return (
    <div className="pp-board-view">
      <header className="pp-board-head">
        <div>
          <span className="pp-eyebrow">CONTACT SHEET / 故事板</span>
          <h1>{project.title}</h1>
          <p>{project.storyPremise}</p>
        </div>
        <div className="pp-board-head__meta">
          <span className="pp-mono">{project.shots.length} FRAMES</span>
          <span className="pp-mono">{project.duration || '时长待定'}</span>
        </div>
      </header>

      {groups.map(({ scene, sceneIndex, shots }) => (
        <section className="pp-film-roll" key={scene.id}>
          <header className="pp-film-roll__head">
            <div>
              <span className="pp-mono">ROLL {String(sceneIndex + 1).padStart(2, '0')}</span>
              <h2>{scene.name}</h2>
              <p>{scene.location} · {scene.time} · {scene.light}</p>
            </div>
            <p className="pp-film-roll__beat">{scene.storyBeat}</p>
          </header>
          {shots.length === 0 ? (
            <div className="pp-empty-inline"><p>此场景暂无镜头</p></div>
          ) : (
            <div className="pp-board-grid">
              {shots.map((shot, shotIndex) => {
                const action = getAction(shot.pose);
                const actionLabel = getShotActionLabel(shot);
                const role = roleById.get(shot.roleId);
                const asset = shot.referenceAssetId
                  ? project.assets[shot.referenceAssetId]
                  : undefined;
                const c0 = palette[shotIndex % palette.length];
                const c1 = palette[(shotIndex + 2) % palette.length];
                const c2 = palette[(shotIndex + 3) % palette.length];
                const frameStyle = {
                  '--pp-frame-c0': c0,
                  '--pp-frame-c1': c1,
                  '--pp-frame-c2': c2,
                } as React.CSSProperties;
                return (
                  <article
                    className={`pp-board-card pp-shot--${shot.shotSize}`}
                    key={shot.id}
                    tabIndex={0}
                  >
                    <div className="pp-board-frame" style={frameStyle}>
                      <div className="pp-board-frame__bg" aria-hidden="true" />
                      <AssetImage
                        src={asset?.thumbUrl || asset?.url}
                        alt={`${actionLabel} 参考图`}
                        className="pp-board-reference"
                        fallback={
                          <PoseGlyph
                            pose={shot.pose}
                            shotSize={shot.shotSize}
                            className="pp-board-glyph"
                          />
                        }
                      />
                      <span className="pp-board-frame__number">
                        #{String(flatIndex.get(shot.id) || shotIndex + 1).padStart(2, '0')}
                      </span>
                      <span className="pp-board-frame__focal">
                        {shot.focalLength}mm
                      </span>
                      <span className="pp-board-frame__size">
                        {shot.shotSize} · {shot.angle}
                      </span>
                      {shot.checked && <span className="pp-board-frame__done">DONE</span>}
                    </div>
                    <div className="pp-board-caption">
                      <div className="pp-board-caption__spec pp-mono">
                        <span>#{String(flatIndex.get(shot.id) || shotIndex + 1).padStart(2, '0')}</span>
                        <i>·</i>
                        <span>{shot.focalLength}mm</span>
                        <i>·</i>
                        <span>{shot.shotSize}</span>
                        <i>·</i>
                        <span>×{shot.count}</span>
                      </div>
                      <div className="pp-board-caption__title">
                        <strong>{actionLabel}</strong>
                        <span>{role?.name || '角色'} / {shot.emotion}</span>
                      </div>
                      <div className="pp-board-caption__note">
                        <span>姿势要点</span>
                        <p>{shot.action || action?.keyPoints}</p>
                        {shot.note && <p className="pp-board-caption__extra">{shot.note}</p>}
                      </div>
                    </div>
                    {onEditShot && (
                      <button
                        type="button"
                        className="pp-board-edit"
                        onClick={() => onEditShot(shot)}
                        aria-label="编辑镜头"
                      >
                        编辑镜头
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

export default StoryboardView;
