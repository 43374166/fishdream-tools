import React, { useEffect, useRef, useState } from 'react';
import {
  PLAN_TEXT_PALETTES,
  getPlanTextPalette,
} from '../usePhotoPlanTheme';

interface Props {
  paletteId: string;
  onChange: (id: string) => void;
  compact?: boolean;
}

const PlanPalettePicker: React.FC<Props> = ({
  paletteId,
  onChange,
  compact,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = getPlanTextPalette(paletteId);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div
      className={`pp-palette-picker ${compact ? 'is-compact' : ''}`}
      ref={rootRef}
    >
      <button
        type="button"
        className={`pp-palette-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title="选择文字配色"
      >
        <span className="pp-palette-trigger__dots" aria-hidden="true">
          <i style={{ background: current.darkAccent }} />
          <i style={{ background: current.lightAccent }} />
          <i style={{ background: 'var(--pp-ink)' }} />
        </span>
        <span className="pp-palette-trigger__label">文字配色</span>
        <b aria-hidden="true">⌄</b>
      </button>

      {open && (
        <div
          className="pp-palette-popover"
          role="listbox"
          aria-label="文字配色方案"
        >
          <header>
            <span className="pp-eyebrow">TEXT PALETTE</span>
            <strong>选择文字配色</strong>
            <p>只改变模块强调色与文字点色，亮暗模式仍跟随平台。</p>
          </header>
          <div className="pp-palette-options">
            {PLAN_TEXT_PALETTES.map((palette) => {
              const active = palette.id === paletteId;
              return (
                <button
                  key={palette.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active ? 'is-active' : ''}
                  onClick={() => {
                    onChange(palette.id);
                    setOpen(false);
                  }}
                >
                  <span
                    className="pp-palette-preview"
                    style={{ '--palette-preview': palette.darkAccent } as React.CSSProperties}
                  >
                    <i />
                    <b>Aa</b>
                    <small>文字</small>
                  </span>
                  <span className="pp-palette-option__copy">
                    <strong>{palette.name}</strong>
                    <small>{palette.description}</small>
                  </span>
                  <span className="pp-palette-check" aria-hidden="true">
                    {active ? '✓' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default PlanPalettePicker;
