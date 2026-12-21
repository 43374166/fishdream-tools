import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import PlanSelect from './PlanSelect';
import {
  ACTION_CATEGORIES,
  BASIC_MOVEMENTS,
  getAction,
  getActionName,
  getBasicAction,
  getCategoryActions,
  getShotActionLabel,
  inferMovement,
  isBasicMovement,
  type BasicMovement,
} from '../actionLibrary';
import {
  ANGLE_PRESETS,
  FOCAL_LENGTHS,
  MAX_FOCAL_LENGTH,
  MIN_FOCAL_LENGTH,
  SHOT_SIZES,
} from '../schema';
import type {
  FocalLength,
  ProjectDoc,
  Shot,
  ShotSize,
} from '../types';
import AssetImage from './AssetImage';

interface Props {
  visible: boolean;
  mode: 'add' | 'edit';
  shot: Shot | null;
  project: ProjectDoc;
  canManageAssets: boolean;
  uploadingReference?: boolean;
  onClose: () => void;
  onSubmit: (shot: Shot) => void;
  onDelete?: (shotId: string) => void;
  onUploadReference?: (file: File) => Promise<string | null>;
  onDeleteReference?: (assetId: string) => Promise<void>;
}

function cloneShot(shot: Shot): Shot {
  return {
    ...shot,
    movement: shot.movement || inferMovement(shot.pose),
    count: Math.max(2, Math.min(5, shot.count)),
    doneCount: Math.max(0, Math.min(shot.count, shot.doneCount || 0)),
  };
}

const ShotEditorModal: React.FC<Props> = ({
  visible,
  mode,
  shot,
  project,
  canManageAssets,
  uploadingReference,
  onClose,
  onSubmit,
  onDelete,
  onUploadReference,
  onDeleteReference,
}) => {
  const [draft, setDraft] = useState<Shot | null>(shot ? cloneShot(shot) : null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [referenceError, setReferenceError] = useState('');
  const [angleCustom, setAngleCustom] = useState(false);
  const [focalCustom, setFocalCustom] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const nextDraft = shot ? cloneShot(shot) : null;
    setDraft(nextDraft);
    setAngleCustom(
      Boolean(
        nextDraft &&
          !ANGLE_PRESETS.some((preset) => preset.value === nextDraft.angle)
      )
    );
    setFocalCustom(
      Boolean(
        nextDraft &&
          !(FOCAL_LENGTHS as readonly number[]).includes(nextDraft.focalLength)
      )
    );
    setFormError('');
    setConfirmDelete(false);
    setReferenceError('');
  }, [shot, visible]);

  useEffect(() => {
    if (!visible) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visible, onClose]);

  const selectedAction = useMemo(() => getAction(draft?.pose), [draft?.pose]);
  const currentRole = project.roles.find((role) => role.id === draft?.roleId);
  const referenceAsset = draft?.referenceAssetId
    ? project.assets[draft.referenceAssetId]
    : undefined;

  if (!visible || !draft) return null;

  const draftMovement = draft.movement.trim();
  const customMovement =
    draft.pose === 'custom_action' ||
    (draftMovement !== '' && !isBasicMovement(draftMovement));
  const selectedMovement = customMovement
    ? ''
    : isBasicMovement(draftMovement)
      ? draftMovement
      : inferMovement(draft.pose);
  const customMovementValue = customMovement
    ? draftMovement === '自定义'
      ? ''
      : draftMovement
    : '';

  const patch = <K extends keyof Shot>(key: K, value: Shot[K]) => {
    setFormError('');
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, [key]: value };
      if (key === 'count') {
        next.doneCount = Math.min(next.doneCount, Number(value));
      }
      return next;
    });
  };

  const selectPose = (pose: string) => {
    if (pose === 'custom_action') {
      selectCustomMovement();
      return;
    }
    const action = getAction(pose);
    setFormError('');
    setDraft((current) =>
      current
        ? {
            ...current,
            pose,
            movement: inferMovement(pose),
            action: action ? `${action.name}：${action.keyPoints}` : current.action,
          }
        : current
    );
  };

  const selectMovement = (movement: BasicMovement) => {
    const action = getBasicAction(movement);
    setFormError('');
    setDraft((current) =>
      current
        ? {
            ...current,
            movement,
            pose: action?.id || current.pose,
            action: action ? `${action.name}：${action.keyPoints}` : current.action,
          }
        : current
    );
  };

  const selectCustomMovement = () => {
    setFormError('');
    setDraft((current) => {
      if (!current) return current;
      const currentMovement = current.movement.trim();
      return {
        ...current,
        pose: 'custom_action',
        movement: isBasicMovement(currentMovement) ? '' : currentMovement,
        action: current.pose === 'custom_action' ? current.action : '',
      };
    });
  };

  const updateCustomMovement = (value: string) => {
    setFormError('');
    setDraft((current) =>
      current ? { ...current, pose: 'custom_action', movement: value } : current
    );
  };

  const selectAngle = (value: string) => {
    setAngleCustom(false);
    setFormError('');
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, angle: value };
      if ((SHOT_SIZES as readonly string[]).includes(value)) {
        next.shotSize = value as ShotSize;
      }
      return next;
    });
  };

  const enableCustomAngle = () => {
    setFormError('');
    setAngleCustom(true);
    if (ANGLE_PRESETS.some((preset) => preset.value === draft.angle)) {
      patch('angle', '');
    }
  };

  const selectFocal = (value: number) => {
    setFocalCustom(false);
    setFormError('');
    patch('focalLength', value as FocalLength);
  };

  const enableCustomFocal = () => {
    setFormError('');
    setFocalCustom(true);
    if ((FOCAL_LENGTHS as readonly number[]).includes(draft.focalLength)) {
      patch('focalLength', 0 as FocalLength);
    }
  };

  const selectRole = (roleId: string) => {
    const role = project.roles.find((item) => item.id === roleId);
    setDraft((current) =>
      current
        ? {
            ...current,
            roleId,
            emotion:
              current.emotion || role?.emotionBeats?.[0] || '安静观察',
          }
        : current
    );
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onUploadReference) return;
    setReferenceError('');
    try {
      const assetId = await onUploadReference(file);
      if (assetId) {
        patch('referenceAssetId', assetId);
      }
    } catch (error) {
      setReferenceError(
        error instanceof Error ? error.message : '参考图上传失败，请重试'
      );
    }
  };

  const handleRemoveReference = async () => {
    if (!draft.referenceAssetId || !onDeleteReference) return;
    const assetId = draft.referenceAssetId;
    patch('referenceAssetId', undefined);
    if (assetId.startsWith('asset_')) {
      await onDeleteReference(assetId);
    }
  };

  const submit = () => {
    if (draft.pose === 'custom_action' && !draft.movement.trim()) {
      setFormError('请输入自定义动作');
      return;
    }
    if (angleCustom && !draft.angle.trim()) {
      setFormError('请输入自定义拍摄角度');
      return;
    }
    if (
      !Number.isFinite(Number(draft.focalLength)) ||
      draft.focalLength < MIN_FOCAL_LENGTH ||
      draft.focalLength > MAX_FOCAL_LENGTH
    ) {
      setFormError(
        `请输入 ${MIN_FOCAL_LENGTH}-${MAX_FOCAL_LENGTH}mm 之间的镜头焦段`
      );
      return;
    }
    const count = Math.max(2, Math.min(5, Math.trunc(draft.count || 2)));
    const doneCount = Math.max(0, Math.min(count, Math.trunc(draft.doneCount || 0)));
    const movement = draft.movement.trim() || inferMovement(draft.pose);
    const focalLength = Math.max(
      MIN_FOCAL_LENGTH,
      Math.min(MAX_FOCAL_LENGTH, Math.trunc(draft.focalLength))
    );
    onSubmit({
      ...draft,
      focalLength: focalLength as FocalLength,
      emotion: draft.emotion.trim() || '沉浸在故事节拍里',
      angle: draft.angle.trim() || '平视',
      movement,
      action:
        draft.action.trim() ||
        (draft.pose === 'custom_action' ? movement : selectedAction?.keyPoints) ||
        `${getActionName(draft.pose)}`,
      note: draft.note.trim(),
      count,
      doneCount,
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="pp-shot-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-shot-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">SHOT DESIGN / 镜头设计</span>
            <h2 id="pp-shot-modal-title">
              {mode === 'add' ? '新增镜头' : '编辑镜头'}
            </h2>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="pp-shot-modal-grid">
          <div className="pp-shot-modal-form">
            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>所属场景</span>
                <PlanSelect
                  value={draft.sceneId}
                  onChange={(event) => patch('sceneId', event.target.value)}
                >
                  {project.scenes.map((scene) => (
                    <option key={scene.id} value={scene.id}>
                      {scene.name} · {scene.location}
                    </option>
                  ))}
                </PlanSelect>
              </label>
              <label className="pp-field">
                <span>角色</span>
                <PlanSelect
                  value={draft.roleId}
                  onChange={(event) => selectRole(event.target.value)}
                >
                  {project.roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </PlanSelect>
              </label>
            </div>

            <label className="pp-field">
              <span>当前情绪</span>
              <input
                value={draft.emotion}
                onChange={(event) => patch('emotion', event.target.value)}
                placeholder="例如：试探、放松、回望"
                list="pp-emotion-presets"
              />
              <datalist id="pp-emotion-presets">
                {(currentRole?.emotionBeats || []).map((beat) => (
                  <option key={beat} value={beat} />
                ))}
              </datalist>
            </label>

            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>景别</span>
                <PlanSelect
                  value={draft.shotSize}
                  onChange={(event) => patch('shotSize', event.target.value as ShotSize)}
                >
                  {SHOT_SIZES.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </PlanSelect>
              </label>
              <label className="pp-field">
                <span>张数</span>
                <PlanSelect
                  value={draft.count}
                  onChange={(event) => patch('count', Number(event.target.value))}
                >
                  {[2, 3, 4, 5].map((value) => (
                    <option key={value} value={value}>×{value}</option>
                  ))}
                </PlanSelect>
              </label>
            </div>

            <div className="pp-field pp-choice-field">
              <span>
                镜头焦段
                <small>选择常用焦段，或输入你实际拥有的镜头焦段</small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="镜头焦段"
              >
                {FOCAL_LENGTHS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={!focalCustom && draft.focalLength === value ? 'is-active' : ''}
                    aria-pressed={!focalCustom && draft.focalLength === value}
                    onClick={() => selectFocal(value)}
                  >
                    {value}mm
                  </button>
                ))}
                <button
                  type="button"
                  className={focalCustom ? 'is-active' : ''}
                  aria-pressed={focalCustom}
                  onClick={enableCustomFocal}
                >
                  自定义
                </button>
              </div>
              {focalCustom ? (
                <input
                  className="pp-choice-custom-input"
                  type="number"
                  min={MIN_FOCAL_LENGTH}
                  max={MAX_FOCAL_LENGTH}
                  step={1}
                  value={draft.focalLength > 0 ? draft.focalLength : ''}
                  onChange={(event) =>
                    patch('focalLength', Number(event.target.value) as FocalLength)
                  }
                  placeholder="输入你的焦段，例如 28、40、70"
                />
              ) : null}
            </div>

            <div className="pp-field pp-choice-field">
              <span>
                拍摄角度
                <small>可直接选择，也可以输入自定义角度</small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="拍摄角度"
              >
                {ANGLE_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className={!angleCustom && draft.angle === preset.value ? 'is-active' : ''}
                    aria-pressed={!angleCustom && draft.angle === preset.value}
                    onClick={() => selectAngle(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={angleCustom ? 'is-active' : ''}
                  aria-pressed={angleCustom}
                  onClick={enableCustomAngle}
                >
                  自定义
                </button>
              </div>
              {angleCustom ? (
                <input
                  className="pp-choice-custom-input"
                  value={draft.angle}
                  onChange={(event) => patch('angle', event.target.value)}
                  placeholder="输入自定义拍摄角度，例如：低机位 45° 侧俯"
                  maxLength={40}
                />
              ) : null}
            </div>

            <div className="pp-field pp-choice-field">
              <span>
                动作
                <small>先选基础动作，也可使用自定义动作</small>
              </span>
              <div
                className="pp-chip-group"
                role="group"
                aria-label="基础动作"
              >
                {BASIC_MOVEMENTS.map((movement) => (
                  <button
                    key={movement}
                    type="button"
                    className={!customMovement && selectedMovement === movement ? 'is-active' : ''}
                    aria-pressed={!customMovement && selectedMovement === movement}
                    onClick={() => selectMovement(movement)}
                  >
                    {movement}
                  </button>
                ))}
                <button
                  type="button"
                  className={customMovement ? 'is-active' : ''}
                  aria-pressed={customMovement}
                  onClick={selectCustomMovement}
                >
                  自定义
                </button>
              </div>
              {customMovement ? (
                <input
                  className="pp-choice-custom-input"
                  value={customMovementValue}
                  onChange={(event) => updateCustomMovement(event.target.value)}
                  placeholder="输入自定义动作，例如：趴在窗台看书"
                  maxLength={40}
                />
              ) : null}
            </div>

            <label className="pp-field">
              <span>
                细分参考姿势
                <small>可选，切换后会同步基础动作</small>
              </span>
              <PlanSelect value={draft.pose} onChange={(event) => selectPose(event.target.value)}>
                {ACTION_CATEGORIES.map((category) => (
                  <optgroup key={category} label={category}>
                    {getCategoryActions(category).map((action) => (
                      <option key={action.id} value={action.id}>
                        {action.name} · 适合 {action.shotSizes.join('/')}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </PlanSelect>
            </label>

            {formError ? (
              <p className="pp-inline-error" role="alert">
                {formError}
              </p>
            ) : null}

            <label className="pp-field">
              <span>动作执行要点</span>
              <textarea
                rows={3}
                value={draft.action}
                onChange={(event) => patch('action', event.target.value)}
                placeholder={
                  customMovement
                    ? '可选：描述自定义动作的发力、视线与节奏'
                    : selectedAction?.keyPoints || '描述动作的发力、视线与节奏'
                }
              />
            </label>

            <label className="pp-field">
              <span>构图与引导备注</span>
              <textarea
                rows={3}
                value={draft.note}
                onChange={(event) => patch('note', event.target.value)}
                placeholder="例如：左侧留白，让回望方向有呼吸空间"
              />
            </label>

            <div className="pp-form-row pp-form-row--2">
              <label className="pp-field">
                <span>已拍张数</span>
                <div className="pp-stepper">
                  <button
                    type="button"
                    onClick={() => patch('doneCount', Math.max(0, draft.doneCount - 1))}
                    aria-label="减少已拍张数"
                  >
                    −
                  </button>
                  <strong>{draft.doneCount} / {draft.count}</strong>
                  <button
                    type="button"
                    onClick={() => patch('doneCount', Math.min(draft.count, draft.doneCount + 1))}
                    aria-label="增加已拍张数"
                  >
                    +
                  </button>
                </div>
              </label>
              <label className="pp-check-field">
                <input
                  type="checkbox"
                  checked={draft.checked}
                  onChange={(event) => patch('checked', event.target.checked)}
                />
                <span>
                  <strong>标记为已完成</strong>
                  <small>现场视图与进度统计会同步显示</small>
                </span>
              </label>
            </div>
          </div>

          <aside className="pp-shot-modal-reference">
            <div className="pp-reference-card">
              <div className="pp-reference-frame">
                <AssetImage
                  src={referenceAsset?.thumbUrl || referenceAsset?.url}
                  alt="镜头参考图"
                  fallback={<span>暂无参考图</span>}
                />
              </div>
              <div className="pp-reference-copy">
                <span className="pp-eyebrow">POSE NOTE</span>
                <strong>{getShotActionLabel(draft)}</strong>
                <p>
                  {draft.action ||
                    selectedAction?.keyPoints ||
                    (customMovement
                      ? '按你填写的自定义动作执行。'
                      : '选择动作库姿势后显示要点。')}
                </p>
              </div>
            </div>

            {canManageAssets && (
              <div className="pp-reference-actions">
                <label className={`pp-upload-button ${uploadingReference ? 'is-busy' : ''}`}>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUpload}
                    disabled={uploadingReference}
                  />
                  {uploadingReference ? '正在处理参考图…' : referenceAsset ? '替换参考图' : '上传参考图'}
                </label>
                {referenceAsset && (
                  <button
                    type="button"
                    className="pp-text-button is-danger"
                    onClick={() => void handleRemoveReference()}
                  >
                    移除参考图
                  </button>
                )}
                <p className="pp-hint">
                  图片仅在浏览器压缩后上传到本站存储；只读分享默认使用低分辨率缩略图。
                </p>
                {referenceError && <p className="pp-inline-error">{referenceError}</p>}
              </div>
            )}
          </aside>
        </div>

        <footer className="pp-modal-foot">
          {mode === 'edit' && onDelete && (
            <div className="pp-modal-foot__left">
              {confirmDelete ? (
                <>
                  <span>确认删除这个镜头？</span>
                  <button
                    type="button"
                    className="pp-text-button is-danger"
                    onClick={() => onDelete(draft.id)}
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
                  删除镜头
                </button>
              )}
            </div>
          )}
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="pp-button is-primary" onClick={submit}>
              {mode === 'add' ? '加入镜头清单' : '保存镜头修改'}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
};

export default ShotEditorModal;
