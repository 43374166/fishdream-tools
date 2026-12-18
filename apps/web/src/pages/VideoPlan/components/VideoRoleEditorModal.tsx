import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GENDER_OPTIONS } from '@/common/planConditions';
import type { Role } from '../types';

interface Props {
  visible: boolean;
  mode: 'add' | 'edit';
  role: Role | null;
  canDelete: boolean;
  onClose: () => void;
  onSubmit: (role: Role) => void;
  onDelete: (id: string) => void;
}

const split = (value: string) => Array.from(new Set(value.split(/[,，、/|;；\n]+/).map((s) => s.trim()).filter(Boolean)));

const VideoRoleEditorModal: React.FC<Props> = ({ visible, mode, role, canDelete, onClose, onSubmit, onDelete }) => {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('未指定');
  const [identity, setIdentity] = useState('');
  const [appearance, setAppearance] = useState('');
  const [wardrobe, setWardrobe] = useState('');
  const [props, setProps] = useState('');
  const [voiceTone, setVoiceTone] = useState('');
  const [arc, setArc] = useState('');
  const [emotionBeats, setEmotionBeats] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(role?.name || '');
    setGender(role?.gender || '未指定');
    setIdentity(role?.identity || '');
    setAppearance(role?.appearance || '');
    setWardrobe((role?.wardrobe || []).join('、'));
    setProps((role?.props || []).join('、'));
    setVoiceTone(role?.voiceTone || '自然口语，停顿可信');
    setArc(role?.arc || '');
    setEmotionBeats((role?.emotionBeats || ['平静观察', '试探靠近', '情绪行动', '松弛余韵']).join('、'));
    setConfirmDelete(false);
  }, [visible, role]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      id: role?.id || `role_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(), gender: gender.trim() || '未指定', identity: identity.trim(), appearance: appearance.trim(),
      wardrobe: split(wardrobe).slice(0, 10), props: split(props).slice(0, 10),
      voiceTone: voiceTone.trim(), arc: arc.trim(), emotionBeats: split(emotionBeats).slice(0, 10),
    });
  };

  return createPortal(
    <div className="pp-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="pp-entity-modal" role="dialog" aria-modal="true" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <header className="pp-modal-head">
          <div><span className="pp-eyebrow">VIDEO CAST / 视频角色</span><h2>{mode === 'add' ? '新增视频角色' : '编辑视频角色'}</h2><p>外形、服装、道具、声线和表演情绪都会进入 AI 分镜上下文。</p></div>
          <button type="button" className="pp-icon-button" onClick={onClose} aria-label="关闭">×</button>
        </header>
        <div className="pp-entity-modal__body">
          <div className="pp-form-row pp-form-row--3">
            <label className="pp-field"><span>角色名称</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus /></label>
            <label className="pp-field"><span>性别</span><select value={gender} onChange={(e) => setGender(e.target.value)}>{GENDER_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label className="pp-field"><span>身份与性格</span><input value={identity} onChange={(e) => setIdentity(e.target.value)} maxLength={180} /></label>
          </div>
          <label className="pp-field"><span>外形与辨识特征</span><input value={appearance} onChange={(e) => setAppearance(e.target.value)} maxLength={300} placeholder="发型、年龄感、体态、标志性外观" /></label>
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field"><span>服装</span><textarea rows={2} value={wardrobe} onChange={(e) => setWardrobe(e.target.value)} placeholder="角色服装，用顿号或逗号分隔" /></label>
            <label className="pp-field"><span>道具</span><textarea rows={2} value={props} onChange={(e) => setProps(e.target.value)} placeholder="随身道具，用顿号或逗号分隔" /></label>
          </div>
          <div className="pp-form-row pp-form-row--2">
            <label className="pp-field"><span>声音气质</span><input value={voiceTone} onChange={(e) => setVoiceTone(e.target.value)} maxLength={120} placeholder="例如：语速慢、轻声、停顿多" /></label>
            <label className="pp-field"><span>情绪节拍</span><input value={emotionBeats} onChange={(e) => setEmotionBeats(e.target.value)} placeholder="平静、试探、紧张、坚定" /></label>
          </div>
          <label className="pp-field"><span>人物弧线</span><textarea rows={3} value={arc} onChange={(e) => setArc(e.target.value)} maxLength={500} /></label>
        </div>
        <footer className="pp-modal-foot">
          <div className="pp-modal-foot__left">
            {mode === 'edit' && canDelete ? (
              confirmDelete ? (
                <><span>删除后关联镜头会转给其他角色。</span><button type="button" className="pp-text-button is-danger" onClick={() => role && onDelete(role.id)}>确认删除</button><button type="button" className="pp-text-button" onClick={() => setConfirmDelete(false)}>取消</button></>
              ) : <button type="button" className="pp-text-button is-danger" onClick={() => setConfirmDelete(true)}>删除角色</button>
            ) : <span className="pp-hint">至少保留一个角色</span>}
          </div>
          <div className="pp-modal-foot__right">
            <button type="button" className="pp-button is-ghost" onClick={onClose}>取消</button>
            <button type="submit" className="pp-button is-primary" disabled={!name.trim()}>{mode === 'add' ? '添加角色' : '保存角色修改'}</button>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};

export default VideoRoleEditorModal;
