import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GENDER_OPTIONS } from '@/common/planConditions';
import type { Role } from '../types';
import PlanSelect from './PlanSelect';

interface Props {
  visible: boolean;
  mode: 'add' | 'edit';
  role: Role | null;
  canDelete: boolean;
  onClose: () => void;
  onSubmit: (role: Role) => void;
  onDelete: (roleId: string) => void;
}

function splitList(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(/[,，、/|;；\n]+/)
    .map((item) => item.trim())
    .filter((item) => {
      if (!item || seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

function newRoleId(): string {
  return `role_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const RoleEditorModal: React.FC<Props> = ({
  visible,
  mode,
  role,
  canDelete,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('女');
  const [identity, setIdentity] = useState('');
  const [arc, setArc] = useState('');
  const [wardrobeText, setWardrobeText] = useState('');
  const [propsText, setPropsText] = useState('');
  const [emotionText, setEmotionText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(role?.name || '');
    setGender(role?.gender || '女');
    setIdentity(role?.identity || '');
    setArc(role?.arc || '');
    setWardrobeText((role?.wardrobe || []).join('、'));
    setPropsText((role?.props || []).join('、'));
    setEmotionText(
      (role?.emotionBeats || ['安静观察', '试探靠近', '自然放松', '暮色回望']).join('、')
    );
    setConfirmDelete(false);
  }, [visible, role]);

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
      id: role?.id || newRoleId(),
      name: cleanName,
      gender: gender.trim() || '女',
      identity: identity.trim(),
      arc: arc.trim(),
      wardrobe: splitList(wardrobeText).slice(0, 8),
      props: splitList(propsText).slice(0, 8),
      emotionBeats: splitList(emotionText).slice(0, 8),
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form
        className="pp-entity-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-role-modal-title"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pp-modal-head">
          <div>
            <span className="pp-eyebrow">CAST EDITOR / 角色卡</span>
            <h2 id="pp-role-modal-title">{mode === 'add' ? '新增角色' : '编辑角色卡'}</h2>
            <p>服装、道具和情绪节拍都可以直接编写，镜头会绑定到这个角色。</p>
          </div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--3">
            <label className="pp-field">
              <span>角色名称</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                placeholder="例如：林知夏"
                required
                autoFocus
              />
            </label>
            <label className="pp-field">
              <span>性别</span>
              <PlanSelect
                value={gender}
                onChange={(event) => setGender(event.target.value)}
              >
                {GENDER_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </PlanSelect>
            </label>
            <label className="pp-field">
              <span>身份与性格</span>
              <input
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                maxLength={160}
                placeholder="例如：高二学生，外冷内热"
              />
            </label>
          </div>

          <label className="pp-field">
            <span>人物弧线</span>
            <textarea
              rows={3}
              value={arc}
              onChange={(event) => setArc(event.target.value)}
              maxLength={400}
              placeholder="角色从故事开始到结束发生了什么情绪变化"
            />
          </label>

          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field">
              <span>服装 <small>用逗号或顿号分隔</small></span>
              <textarea
                rows={3}
                value={wardrobeText}
                onChange={(event) => setWardrobeText(event.target.value)}
                placeholder="白衬衫、深蓝百褶裙、乐福鞋"
              />
            </label>
            <label className="pp-field">
              <span>道具 <small>用逗号或顿号分隔</small></span>
              <textarea
                rows={3}
                value={propsText}
                onChange={(event) => setPropsText(event.target.value)}
                placeholder="帆布包、旧相机、透明雨伞"
              />
            </label>
          </div>

          <label className="pp-field">
            <span>情绪节拍 <small>按故事推进顺序填写</small></span>
            <input
              value={emotionText}
              onChange={(event) => setEmotionText(event.target.value)}
              placeholder="安静观察、试探靠近、自然放松、暮色回望"
            />
          </label>
        </div>

        <footer className="pp-modal-foot">
          <div className="pp-modal-foot__left">
            {mode === 'edit' && canDelete ? (
              confirmDelete ? (
                <>
                  <span>删除后，关联镜头会转给其他角色。</span>
                  <button
                    type="button"
                    className="pp-text-button is-danger"
                    onClick={() => role && onDelete(role.id)}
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
                  删除角色
                </button>
              )
            ) : (
              <span className="pp-hint">至少保留一个角色</span>
            )}
          </div>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="pp-button is-primary" disabled={!name.trim()}>
              {mode === 'add' ? '添加角色' : '保存角色修改'}
            </button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default RoleEditorModal;
