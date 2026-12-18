import React from 'react';
import type { Blocking, Direction, Role } from '../types';

const DIRECTION_DEGREES: Record<Direction, number> = {
  右: 0,
  右下: 45,
  下: 90,
  左下: 135,
  左: 180,
  左上: 225,
  上: 270,
  右上: 315,
};

const SUBJECT_COLORS = ['var(--pp-accent)', 'var(--pp-blue)', 'var(--pp-warm)', 'var(--pp-green)', 'var(--pp-danger)', '#b68cff'];

interface Props {
  blocking: Blocking;
  roles: Role[];
  compact?: boolean;
  label?: string;
}

function px(value: number): number {
  return 30 + (Math.max(0, Math.min(100, value)) / 100) * 300;
}

function py(value: number): number {
  return 24 + (Math.max(0, Math.min(100, value)) / 100) * 184;
}

const BlockingDiagram: React.FC<Props> = ({ blocking, roles, compact, label }) => {
  const cameraX = px(blocking.cameraX);
  const cameraY = py(blocking.cameraY);
  const cameraDegree = DIRECTION_DEGREES[blocking.cameraFacing] ?? 270;
  const cameraRad = (cameraDegree * Math.PI) / 180;
  const halfFov = ((blocking.fov / 2) * Math.PI) / 180;
  const radius = 150;
  const p1 = {
    x: cameraX + Math.cos(cameraRad - halfFov) * radius,
    y: cameraY + Math.sin(cameraRad - halfFov) * radius,
  };
  const p2 = {
    x: cameraX + Math.cos(cameraRad + halfFov) * radius,
    y: cameraY + Math.sin(cameraRad + halfFov) * radius,
  };
  const roleMap = new Map(roles.map((role, index) => [role.id, { role, index }]));

  return (
    <svg
      className="vp-diagram"
      viewBox="0 0 360 232"
      role="img"
      aria-label={label || '机位与角色站位俯视图'}
    >
      <defs>
        <pattern id="vp-grid" width="30" height="23" patternUnits="userSpaceOnUse">
          <path d="M 30 0 L 0 0 0 23" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
        </pattern>
        <radialGradient id="vp-camera-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--pp-accent)" stopOpacity="0.92" />
          <stop offset="100%" stopColor="var(--pp-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="360" height="232" fill="url(#vp-grid)" />
      <rect x="30" y="24" width="300" height="184" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.14" />
      <path
        d={`M ${cameraX} ${cameraY} L ${p1.x} ${p1.y} A ${radius} ${radius} 0 0 1 ${p2.x} ${p2.y} Z`}
        fill="var(--pp-accent)"
        fillOpacity="0.13"
        stroke="var(--pp-accent)"
        strokeOpacity="0.52"
        strokeWidth="1.5"
      />
      <line x1={cameraX} y1={cameraY} x2={cameraX + Math.cos(cameraRad) * radius} y2={cameraY + Math.sin(cameraRad) * radius} stroke="var(--pp-accent)" strokeOpacity="0.34" strokeDasharray="4 5" />
      <circle cx={cameraX} cy={cameraY} r="28" fill="url(#vp-camera-glow)" opacity="0.45" />

      {blocking.subjects.map((subject) => {
        const info = roleMap.get(subject.roleId);
        const color = SUBJECT_COLORS[(info?.index || 0) % SUBJECT_COLORS.length];
        const sx = px(subject.x);
        const sy = py(subject.y);
        const degree = DIRECTION_DEGREES[subject.facing] ?? 90;
        const rad = (degree * Math.PI) / 180;
        const arrowX = sx + Math.cos(rad) * 25;
        const arrowY = sy + Math.sin(rad) * 25;
        const name = info?.role.name || subject.roleId;
        return (
          <g key={subject.roleId}>
            <line x1={sx} y1={sy} x2={arrowX} y2={arrowY} stroke={color} strokeWidth="3" strokeLinecap="round" />
            <path
              d={`M ${arrowX} ${arrowY - 5} L ${arrowX + 5} ${arrowY + 5} L ${arrowX - 5} ${arrowY + 5} Z`}
              fill={color}
              transform={`rotate(${degree + 90} ${arrowX} ${arrowY})`}
            />
            <circle cx={sx} cy={sy} r="17" fill="var(--pp-surface)" stroke={color} strokeWidth="3" />
            <text x={sx} y={sy + 4} textAnchor="middle" fill={color} fontSize="11" fontWeight="800">
              {name.slice(0, 1).toUpperCase()}
            </text>
            <rect x={sx - 34} y={sy + 21} width="68" height="18" rx="5" fill="var(--pp-surface)" fillOpacity="0.9" />
            <text x={sx} y={sy + 34} textAnchor="middle" fill="var(--pp-ink)" fontSize="9" fontWeight="650">
              {name.length > 7 ? `${name.slice(0, 7)}…` : name}
            </text>
            {!compact && subject.movement && (
              <text x={sx} y={sy - 23} textAnchor="middle" fill="var(--pp-muted)" fontSize="8">
                {subject.movement.length > 12 ? `${subject.movement.slice(0, 12)}…` : subject.movement}
              </text>
            )}
          </g>
        );
      })}

      <g transform={`translate(${cameraX} ${cameraY})`}>
        <circle r="14" fill="var(--pp-surface)" stroke="var(--pp-accent)" strokeWidth="2.5" />
        <g transform={`rotate(${cameraDegree})`}>
          <path d="M -7 -6 L 6 0 L -7 6 Z" fill="var(--pp-accent)" />
        </g>
        <text x="0" y="29" textAnchor="middle" fill="var(--pp-accent)" fontSize="8" fontWeight="800" letterSpacing="0.08em">
          CAM
        </text>
      </g>
      {!compact && (
        <g fill="var(--pp-muted)" fontSize="8" fontFamily="ui-monospace, monospace">
          <text x="16" y="16">FOV {blocking.fov}° · 俯视机位图</text>
          <text x="344" y="222" textAnchor="end">CAM ({blocking.cameraX},{blocking.cameraY})</text>
        </g>
      )}
    </svg>
  );
};

export default BlockingDiagram;
