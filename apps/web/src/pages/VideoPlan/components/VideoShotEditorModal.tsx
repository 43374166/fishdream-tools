import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  VIDEO_CAMERA_ANGLES,
  VIDEO_CAMERA_MOVEMENTS,
  VIDEO_DIRECTIONS,
  VIDEO_EXPRESSIONS,
  VIDEO_FOCAL_LENGTHS,
  VIDEO_SHOT_SIZES,
} from '../schema';
import type {
  BlockingSubject,
  CameraAngle,
  CameraMovement,
  DialogueLine,
  Direction,
  Expression,
  FocalLength,
  ProjectDoc,
  Shot,
  ShotSize,
} from '../types';

interface Props {
  visible: boolean;
  mode: 'add' | 'edit';
  shot: Shot | null;
  project: ProjectDoc;
  onClose: () => void;
  onSubmit: (shot: Shot) => void;
  onDelete?: (shotId: string) => void;
}

function cloneShot(shot: Shot): Shot {
  return {
    ...shot,
    roleIds: [...shot.roleIds],
    dialogue: shot.dialogue.map((line) => ({ ...line })),
    blocking: {
      ...shot.blocking,
      subjects: shot.blocking.subjects.map((subject) => ({ ...subject })),
    },
  };
}

function newSubject(roleId: string, index = 0): BlockingSubject {
  return {
    roleId,
    x: index === 0 ? 44 : Math.min(78, 44 + index * 18),
    y: index % 2 === 0 ? 48 : 56,
    facing: '下',
    movement: '原地',
  };
}

function newDialogue(roleId: string, index: number): DialogueLine {
  return {
    id: `dlg_${Date.now().toString(36)}${index}${Math.random().toString(36).slice(2, 5)}`,
    roleId,
    text: '',
    emotion: '平静',
    delivery: '自然口语',
  };
}

const RangeField: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}> = ({ label, value, min = 0, max = 100, onChange }) => (
  <label className="vp-range-field">
    <span>{label}</span>
    <div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) =>
          onChange(Math.max(min, Math.min(max, Number(event.target.value) || 0)))
        }
      />
    </div>
  </label>
);

const VideoShotEditorModal: React.FC<Props> = ({
  visible,
  mode,
  shot,
  project,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [draft, setDraft] = useState<Shot | null>(shot ? cloneShot(shot) : null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDraft(shot ? cloneShot(shot) : null);
    setConfirmDelete(false);
  }, [visible, shot]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  const roleMap = useMemo(
    () => new Map(project.roles.map((role) => [role.id, role])),
    [project.roles]
  );

  if (!visible || !draft) return null;

  const patch = <K extends keyof Shot>(key: K, value: Shot[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const patchBlocking = <K extends keyof Shot['blocking']>(
    key: K,
    value: Shot['blocking'][K]
  ) =>
    setDraft((current) =>
      current
        ? { ...current, blocking: { ...current.blocking, [key]: value } }
        : current
    );

  const toggleRole = (roleId: string, checked: boolean) => {
    setDraft((current) => {
      if (!current) return current;
      if (!checked && current.roleIds.length <= 1) return current;
      let roleIds = checked
        ? Array.from(new Set([...current.roleIds, roleId]))
        : current.roleIds.filter((id) => id !== roleId);
      let primaryRoleId = current.primaryRoleId;
      if (!roleIds.includes(primaryRoleId)) primaryRoleId = roleIds[0];
      const subjects = roleIds.map(
        (id) =>
          current.blocking.subjects.find((subject) => subject.roleId === id) ||
          newSubject(id, roleIds.indexOf(id))
      );
      return {
        ...current,
        roleIds,
        primaryRoleId,
        blocking: { ...current.blocking, subjects },
        dialogue: current.dialogue.filter((line) => roleIds.includes(line.roleId)),
      };
    });
  };

  const changePrimaryRole = (roleId: string) =>
    setDraft((current) => {
      if (!current) return current;
      const roleIds = Array.from(new Set([current.primaryRoleId, roleId]));
      const subjects = roleIds.map(
        (id) =>
          current.blocking.subjects.find((subject) => subject.roleId === id) ||
          newSubject(id, roleIds.indexOf(id))
      );
      return {
        ...current,
        primaryRoleId: roleId,
        roleIds,
        blocking: { ...current.blocking, subjects },
      };
    });

  const patchSubject = (
    roleId: string,
    patchValue: Partial<BlockingSubject>
  ) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            blocking: {
              ...current.blocking,
              subjects: current.blocking.subjects.map((subject) =>
                subject.roleId === roleId
                  ? { ...subject, ...patchValue }
                  : subject
              ),
            },
          }
        : current
    );

  const patchDialogue = (id: string, patchValue: Partial<DialogueLine>) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            dialogue: current.dialogue.map((line) =>
              line.id === id ? { ...line, ...patchValue } : line
            ),
          }
        : current
    );

  const submit = () => {
    const roleIds = draft.roleIds.length ? draft.roleIds : [project.roles[0].id];
    const primaryRoleId = roleIds.includes(draft.primaryRoleId)
      ? draft.primaryRoleId
      : roleIds[0];
    const subjects = roleIds.map(
      (id) =>
        draft.blocking.subjects.find((subject) => subject.roleId === id) ||
        newSubject(id, roleIds.indexOf(id))
    );
    const dialogue = draft.dialogue
      .filter((line) => line.text.trim() && roleIds.includes(line.roleId))
      .map((line) => ({ ...line, text: line.text.trim() }));
    const plannedTakes = Math.max(1, Math.min(5, Math.trunc(draft.plannedTakes || 1)));
    onSubmit({
      ...draft,
      title: draft.title.trim() || '未命名镜头',
      roleIds,
      primaryRoleId,
      blocking: { ...draft.blocking, subjects },
      dialogue,
      plannedTakes,
      completedTakes: Math.min(plannedTakes, Math.max(0, Math.trunc(draft.completedTakes || 0))),
      durationSec: Math.max(1, Math.min(60, Math.trunc(draft.durationSec || 3))),
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="pp-shot-modal vp-shot-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vp-shot-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">VIDEO SHOT / 视频镜头</span>
            <h2 id="vp-shot-modal-title">{mode === 'add' ? '新增视频镜头' : '编辑视频镜头'}</h2>
            <p>机位、人物站位、台词、表情与动作都在这里完成。</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">×</button>
        </header>

        <div className="vp-shot-editor">
          <section className="vp-editor-section">
            <div className="vp-editor-section__title"><span>01</span><h3>镜头基础</h3></div>
            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>镜头标题</span>
                <input
                  value={draft.title}
                  onChange={(event) => patch('title', event.target.value)}
                  placeholder="例如：雨夜长廊的第一次回望"
                  maxLength={100}
                />
              </label>
              <label className="pp-field">
                <span>所属场景</span>
                <select
                  value={draft.sceneId}
                  onChange={(event) => patch('sceneId', event.target.value)}
                >
                  {project.scenes.map((scene) => (
                    <option key={scene.id} value={scene.id}>{scene.name} · {scene.location}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="pp-form-row pp-form-row--4">
              <label className="pp-field">
                <span>主角色</span>
                <select
                  value={draft.primaryRoleId}
                  onChange={(event) => changePrimaryRole(event.target.value)}
                >
                  {project.roles.map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </label>
              <label className="pp-field">
                <span>时长（秒）</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draft.durationSec}
                  onChange={(event) => patch('durationSec', Number(event.target.value))}
                />
              </label>
              <label className="pp-field">
                <span>景别</span>
                <select value={draft.shotSize} onChange={(event) => patch('shotSize', event.target.value as ShotSize)}>
                  {VIDEO_SHOT_SIZES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="pp-field">
                <span>焦段</span>
                <select value={draft.focalLength} onChange={(event) => patch('focalLength', Number(event.target.value) as FocalLength)}>
                  {VIDEO_FOCAL_LENGTHS.map((value) => <option key={value} value={value}>{value}mm</option>)}
                </select>
              </label>
            </div>

            <div className="pp-form-row pp-form-row--4">
              <label className="pp-field">
                <span>机位角度</span>
                <select value={draft.cameraAngle} onChange={(event) => patch('cameraAngle', event.target.value as CameraAngle)}>
                  {VIDEO_CAMERA_ANGLES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="pp-field">
                <span>运镜</span>
                <select value={draft.cameraMovement} onChange={(event) => patch('cameraMovement', event.target.value as CameraMovement)}>
                  {VIDEO_CAMERA_MOVEMENTS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="pp-field">
                <span>计划条数</span>
                <select value={draft.plannedTakes} onChange={(event) => patch('plannedTakes', Number(event.target.value))}>
                  {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} 条</option>)}
                </select>
              </label>
              <label className="pp-field">
                <span>已完成条数</span>
                <input
                  type="number"
                  min={0}
                  max={draft.plannedTakes}
                  value={draft.completedTakes}
                  onChange={(event) => patch('completedTakes', Number(event.target.value))}
                />
              </label>
            </div>

            <div className="pp-field">
              <span>出镜角色</span>
              <div className="vp-role-checks">
                {project.roles.map((role) => {
                  const checked = draft.roleIds.includes(role.id);
                  return (
                    <label key={role.id} className={checked ? 'is-active' : ''}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => toggleRole(role.id, event.target.checked)}
                      />
                      {role.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="vp-editor-section">
            <div className="vp-editor-section__title"><span>02</span><h3>机位与人物站位</h3></div>
            <label className="pp-field">
              <span>真实机位位置描述</span>
              <input
                value={draft.cameraPosition}
                onChange={(event) => patch('cameraPosition', event.target.value)}
                placeholder="例如：走廊尽头靠窗，低机位，镜头略向右上方"
              />
            </label>
            <div className="vp-blocking-controls">
              <RangeField label="机位 X" value={draft.blocking.cameraX} onChange={(value) => patchBlocking('cameraX', value)} />
              <RangeField label="机位 Y" value={draft.blocking.cameraY} onChange={(value) => patchBlocking('cameraY', value)} />
              <label className="pp-field">
                <span>机位朝向</span>
                <select
                  value={draft.blocking.cameraFacing}
                  onChange={(event) => patchBlocking('cameraFacing', event.target.value as Direction)}
                >
                  {VIDEO_DIRECTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <RangeField label="视野 FOV" min={25} max={110} value={draft.blocking.fov} onChange={(value) => patchBlocking('fov', value)} />
            </div>
            <div className="vp-subject-grid">
              {draft.blocking.subjects.map((subject, index) => {
                const role = roleMap.get(subject.roleId);
                return (
                  <article key={subject.roleId} className="vp-subject-card">
                    <header>
                      <strong>{String.fromCharCode(65 + index)} · {role?.name || subject.roleId}</strong>
                      <span>站位 {subject.x},{subject.y}</span>
                    </header>
                    <RangeField label="X" value={subject.x} onChange={(value) => patchSubject(subject.roleId, { x: value })} />
                    <RangeField label="Y" value={subject.y} onChange={(value) => patchSubject(subject.roleId, { y: value })} />
                    <label className="pp-field">
                      <span>面向</span>
                      <select value={subject.facing} onChange={(event) => patchSubject(subject.roleId, { facing: event.target.value as Direction })}>
                        {VIDEO_DIRECTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </label>
                    <label className="pp-field">
                      <span>站位移动</span>
                      <input
                        value={subject.movement}
                        onChange={(event) => patchSubject(subject.roleId, { movement: event.target.value })}
                        placeholder="例如：向对方靠近半步"
                      />
                    </label>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="vp-editor-section">
            <div className="vp-editor-section__title"><span>03</span><h3>动作、表情与台词</h3></div>
            <div className="pp-form-row pp-form-row--3">
              <label className="pp-field">
                <span>主要表情</span>
                <select value={draft.expression} onChange={(event) => patch('expression', event.target.value as Expression)}>
                  {VIDEO_EXPRESSIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="pp-field vp-span-2">
                <span>表情与眼神提示</span>
                <input
                  value={draft.expressionCue}
                  onChange={(event) => patch('expressionCue', event.target.value)}
                  placeholder="例如：嘴角克制，眼神从犹豫转为坚定"
                />
              </label>
            </div>
            <label className="pp-field">
              <span>角色动作</span>
              <textarea
                rows={3}
                value={draft.action}
                onChange={(event) => patch('action', event.target.value)}
                placeholder="描述谁在什么位置做什么动作，动作与情绪如何变化"
              />
            </label>

            <div className="vp-dialogue-editor">
              <div className="vp-dialogue-editor__head">
                <div>
                  <strong>角色台词</strong>
                  <span>可留空；每句台词包含角色、情绪与表演提示</span>
                </div>
                <button
                  type="button"
                  className="pp-button is-small"
                  onClick={() =>
                    setDraft((current) =>
                      current
                        ? { ...current, dialogue: [...current.dialogue, newDialogue(current.primaryRoleId, current.dialogue.length)] }
                        : current
                    )
                  }
                  disabled={draft.dialogue.length >= 8}
                >
                  ＋ 添加台词
                </button>
              </div>
              {draft.dialogue.length === 0 ? (
                <div className="vp-dialogue-empty">本镜头暂无台词，可点击右上角添加。</div>
              ) : (
                draft.dialogue.map((line, index) => (
                  <article key={line.id} className="vp-dialogue-row">
                    <header>
                      <span>台词 {index + 1}</span>
                      <button type="button" className="pp-text-button is-danger" onClick={() =>
                        setDraft((current) => current ? { ...current, dialogue: current.dialogue.filter((item) => item.id !== line.id) } : current)
                      }>删除</button>
                    </header>
                    <div className="pp-form-row pp-form-row--3">
                      <label className="pp-field">
                        <span>说话角色</span>
                        <select value={line.roleId} onChange={(event) => patchDialogue(line.id, { roleId: event.target.value })}>
                          {draft.roleIds.map((id) => <option key={id} value={id}>{roleMap.get(id)?.name || id}</option>)}
                        </select>
                      </label>
                      <label className="pp-field">
                        <span>台词情绪</span>
                        <select value={line.emotion} onChange={(event) => patchDialogue(line.id, { emotion: event.target.value as Expression })}>
                          {VIDEO_EXPRESSIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="pp-field">
                        <span>表演提示</span>
                        <input value={line.delivery} onChange={(event) => patchDialogue(line.id, { delivery: event.target.value })} placeholder="停顿、轻声、压低语速" />
                      </label>
                    </div>
                    <label className="pp-field">
                      <span>台词内容</span>
                      <textarea rows={2} value={line.text} onChange={(event) => patchDialogue(line.id, { text: event.target.value })} placeholder="角色实际说出的台词" />
                    </label>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="vp-editor-section">
            <div className="vp-editor-section__title"><span>04</span><h3>声音、光线与调度备注</h3></div>
            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>声音设计</span>
                <textarea rows={2} value={draft.sound} onChange={(event) => patch('sound', event.target.value)} placeholder="环境声、对白、音效、音乐" />
              </label>
              <label className="pp-field">
                <span>光线</span>
                <textarea rows={2} value={draft.lighting} onChange={(event) => patch('lighting', event.target.value)} placeholder="主光方向、色温、轮廓光" />
              </label>
            </div>
            <label className="pp-field">
              <span>构图与调度注意</span>
              <textarea rows={2} value={draft.note} onChange={(event) => patch('note', event.target.value)} placeholder="镜头运动节奏、站位关系、构图留白" />
            </label>
            <label className="pp-check-field">
              <input type="checkbox" checked={draft.checked} onChange={(event) => patch('checked', event.target.checked)} />
              <span><strong>标记本镜头已完成</strong><small>现场执行与进度统计会同步显示</small></span>
            </label>
          </section>
        </div>

        <footer className="pp-modal-foot">
          <div className="pp-modal-foot__left">
            {mode === 'edit' && onDelete && (
              confirmDelete ? (
                <>
                  <span>确认删除这个镜头？</span>
                  <button type="button" className="pp-text-button is-danger" onClick={() => onDelete(draft.id)}>确认删除</button>
                  <button type="button" className="pp-text-button" onClick={() => setConfirmDelete(false)}>取消</button>
                </>
              ) : (
                <button type="button" className="pp-text-button is-danger" onClick={() => setConfirmDelete(true)}>删除镜头</button>
              )
            )}
          </div>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>取消</button>
            <button type="button" className="pp-button is-primary" onClick={submit}>
              {mode === 'add' ? '加入视频镜头' : '保存镜头修改'}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
};

export default VideoShotEditorModal;
