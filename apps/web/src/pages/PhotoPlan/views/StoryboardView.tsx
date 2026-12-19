import React, { useMemo } from 'react';
import { getAction, getShotActionLabel } from '../actionLibrary';
import type { ProjectDoc, Shot } from '../types';
import AssetImage from '../components/AssetImage';
import PoseGlyph from '../components/PoseGlyph';

interface Props {
  project: ProjectDoc;
  onEditShot?: (shot: Shot) => void;
  narrative?: boolean;
}

function poseCueFor(shot: Shot, actionLabel: string, actionKeyPoints?: string) {
  let text = String(shot.action || actionKeyPoints || '').trim();
  for (const separator of ['：', ':']) {
    const prefix = `${actionLabel}${separator}`;
    if (text.startsWith(prefix)) {
      text = text.slice(prefix.length).trim();
      break;
    }
  }
  return text || '按照动作类型自然完成姿势，保持肩膀放松、视线明确。';
}

function cameraCueFor(shot: Shot) {
  const note = String(shot.note || '').trim();
  if (note) return note;
  const framing: Record<string, string> = {
    远景: '先把环境拍完整，人物放在三分线一侧',
    全景: '拍全身并留一点环境，头顶保留呼吸空间',
    中景: '带到腰部以上，注意肩线和手势不贴边',
    近景: '靠近面部与肩膀，背景保持干净',
    特写: '只留关键局部，对焦眼睛或手部细节',
  };
  return `${shot.focalLength}mm ${shot.angle}，${
    framing[shot.shotSize] || '保持人物与背景分离，给视线方向留出空间'
  }；连拍抓动作最舒展的一帧。`;
}

const StoryboardView: React.FC<Props> = ({
  project,
  onEditShot,
  narrative = false,
}) => {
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

  if (narrative) {
    return (
      <div className="pp-board-view pp-board-view--narrative">
        <header className="pp-board-head">
          <div>
            <span className="pp-eyebrow">SHARED STORYBOARD / 拍摄故事</span>
            <h1>{project.title}</h1>
            <p>{project.storyPremise}</p>
          </div>
          <div className="pp-board-head__meta">
            <span className="pp-mono">{project.shots.length} ACTIONS</span>
            <span className="pp-mono">{project.duration || '时长待定'}</span>
          </div>
        </header>

        {groups.map(({ scene, sceneIndex, shots }) => (
          <section
            className="pp-film-roll pp-film-roll--narrative"
            key={scene.id}
          >
            <header className="pp-film-roll__head pp-film-roll__head--narrative">
              <div>
                <span className="pp-mono">
                  STORY {String(sceneIndex + 1).padStart(2, '0')} / 第{' '}
                  {sceneIndex + 1} 场
                </span>
                <h2>{scene.name}</h2>
                <p>
                  {[scene.location, scene.time, scene.weather]
                    .filter(Boolean)
                    .join(' · ') || '按现场环境自然展开'}
                </p>
              </div>
              <div className="pp-narrative-story">
                <span className="pp-eyebrow">STORY / 先讲故事</span>
                <p>{scene.storyBeat || '按照这一场的情绪自然推进故事。'}</p>
              </div>
            </header>

            {shots.length === 0 ? (
              <div className="pp-empty-inline">
                <p>此场景暂无动作</p>
              </div>
            ) : (
              <div className="pp-narrative-list">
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
                  const flat = flatIndex.get(shot.id) || shotIndex + 1;
                  return (
                    <article className="pp-narrative-card" key={shot.id}>
                      <div className="pp-narrative-frame" style={frameStyle}>
                        <div
                          className="pp-board-frame__bg"
                          aria-hidden="true"
                        />
                        <AssetImage
                          src={asset?.thumbUrl || asset?.url}
                          alt={`${actionLabel} 例图`}
                          className="pp-narrative-image"
                          fallback={
                            <PoseGlyph
                              pose={shot.pose}
                              shotSize={shot.shotSize}
                              className="pp-narrative-glyph"
                            />
                          }
                        />
                        {shot.checked && (
                          <span className="pp-board-frame__done">DONE</span>
                        )}
                      </div>

                      <div className="pp-narrative-card__body">
                        <header className="pp-narrative-title">
                          <div>
                            <span className="pp-eyebrow">
                              MODEL POSE / 模特摆姿 · ACTION{' '}
                              {String(flat).padStart(2, '0')}
                            </span>
                            <h3>{actionLabel}</h3>
                          </div>
                          <div className="pp-narrative-person">
                            <strong>{role?.name || '模特'}</strong>
                            <span>{shot.emotion}</span>
                          </div>
                        </header>
                        <p className="pp-narrative-pose">
                          {poseCueFor(shot, actionLabel, action?.keyPoints)}
                        </p>

                        <section className="pp-narrative-camera">
                          <span className="pp-eyebrow">
                            PHOTOGRAPHER / 摄影师怎么拍
                          </span>
                          <h4>
                            {shot.shotSize} · {shot.angle} ·{' '}
                            {shot.focalLength}mm · 建议 {shot.count} 张
                          </h4>
                          <p>{cameraCueFor(shot)}</p>
                        </section>

                        <footer className="pp-narrative-next">
                          <span>
                            {shot.checked
                              ? '本镜已完成'
                              : `完成进度 ${shot.doneCount}/${shot.count}`}
                          </span>
                          <span>
                            {shotIndex < shots.length - 1
                              ? '下一个动作 ↓'
                              : sceneIndex < groups.length - 1
                                ? '进入下一场故事 ↓'
                                : '故事结束'}
                          </span>
                        </footer>
                      </div>

                      {onEditShot && (
                        <button
                          type="button"
                          className="pp-board-edit pp-narrative-edit"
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
  }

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
              <span className="pp-mono">
                ROLL {String(sceneIndex + 1).padStart(2, '0')}
              </span>
              <h2>{scene.name}</h2>
              <p>
                {scene.location} · {scene.time} · {scene.light}
              </p>
            </div>
            <p className="pp-film-roll__beat">{scene.storyBeat}</p>
          </header>
          {shots.length === 0 ? (
            <div className="pp-empty-inline">
              <p>此场景暂无镜头</p>
            </div>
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
                        #
                        {String(
                          flatIndex.get(shot.id) || shotIndex + 1
                        ).padStart(2, '0')}
                      </span>
                      <span className="pp-board-frame__focal">
                        {shot.focalLength}mm
                      </span>
                      <span className="pp-board-frame__size">
                        {shot.shotSize} · {shot.angle}
                      </span>
                      {shot.checked && (
                        <span className="pp-board-frame__done">DONE</span>
                      )}
                    </div>
                    <div className="pp-board-caption">
                      <div className="pp-board-caption__spec pp-mono">
                        <span>
                          #
                          {String(
                            flatIndex.get(shot.id) || shotIndex + 1
                          ).padStart(2, '0')}
                        </span>
                        <i>·</i>
                        <span>{shot.focalLength}mm</span>
                        <i>·</i>
                        <span>{shot.shotSize}</span>
                        <i>·</i>
                        <span>×{shot.count}</span>
                      </div>
                      <div className="pp-board-caption__title">
                        <strong>{actionLabel}</strong>
                        <span>
                          {role?.name || '角色'} / {shot.emotion}
                        </span>
                      </div>
                      <div className="pp-board-caption__note">
                        <span>姿势要点</span>
                        <p>
                          {poseCueFor(shot, actionLabel, action?.keyPoints)}
                        </p>
                        {shot.note && (
                          <p className="pp-board-caption__extra">{shot.note}</p>
                        )}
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
