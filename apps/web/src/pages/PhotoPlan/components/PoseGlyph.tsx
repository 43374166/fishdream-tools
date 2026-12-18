import React from 'react';
import { getAction } from '../actionLibrary';

interface Props {
  pose: string;
  shotSize?: string;
  className?: string;
  compact?: boolean;
}

const PoseGlyph: React.FC<Props> = ({ pose, shotSize, className, compact }) => {
  const action = getAction(pose);
  const category = action?.category || '站姿';
  const key = action?.silhouette || action?.id || '';
  const isDynamic = category === '跑' || category === '跳' || category === '跳跃' || /run|jump|leap/.test(key);
  const isLow = category === '坐姿' || category === '蹲姿' || /sit|squat|crouch/.test(key);
  const isLie = category === '躺' || /lie/.test(key);
  const isProne = category === '趴姿' || /prone/.test(key);
  const isBack = category === '背影' || /back/.test(key);
  const isDetail = shotSize === '特写' || category === '手部' || /hand|finger/.test(key);
  const isProp = category === '道具互动' || /prop/.test(key);
  const scale = shotSize === '远景' ? 0.62 : shotSize === '全景' ? 0.82 : shotSize === '中景' ? 1.04 : shotSize === '近景' ? 1.28 : 1.42;

  return (
    <svg
      className={className}
      viewBox="0 0 360 240"
      role="img"
      aria-label={`${action?.name || '动作'}示意剪影`}
      preserveAspectRatio="xMidYMid slice"
    >
      <g opacity="0.18" stroke="currentColor" strokeWidth="0.7" fill="none">
        <path d="M0 40H360M0 200H360M72 0V240M288 0V240" />
        <circle cx="180" cy="120" r="96" strokeDasharray="3 7" />
      </g>
      {!compact && (
        <g opacity="0.16" fill="currentColor" fontFamily="ui-monospace, monospace" fontSize="9" letterSpacing="2">
          <text x="18" y="24">FRAME STUDY / {String(category).toUpperCase()}</text>
          <text x="18" y="226">SHOT SIZE · {shotSize || '未定'}</text>
          <text x="342" y="226" textAnchor="end">POSE {action?.id?.slice(0, 12).toUpperCase() || '—'}</text>
        </g>
      )}
      <g transform={`translate(180 126) scale(${scale}) translate(-180 -126)`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {isDetail ? (
          <>
            <path d="M132 182C154 145 161 109 193 82C215 64 244 66 258 86C270 104 265 128 248 139" strokeWidth="13" opacity="0.94" />
            <path d="M158 144C127 139 112 118 118 96M184 116C165 94 173 67 197 58M204 104C230 117 248 108 262 93" strokeWidth="7" />
            <path d="M178 80L196 62L212 79M216 70L250 86M120 98L138 88" strokeWidth="4" opacity="0.72" />
            {isProp && <circle cx="248" cy="125" r="29" strokeWidth="5" opacity="0.62" />}
          </>
        ) : isProne ? (
          <>
            <circle cx="96" cy="132" r="17" fill="currentColor" stroke="none" />
            <path d="M115 135C151 127 184 127 222 134M215 134C243 144 270 150 301 148M207 133C226 113 246 97 266 85M213 137C230 158 250 175 276 183" strokeWidth="12" />
            <path d="M96 118C83 112 77 101 78 90" strokeWidth="4" opacity="0.75" />
            <path d="M268 87L284 76M276 183L294 178" strokeWidth="6" />
          </>
        ) : isLie ? (
          <>
            <circle cx="98" cy="135" r="17" fill="currentColor" stroke="none" />
            <path d="M117 137C154 129 179 126 216 134M213 134C241 145 268 153 296 151M205 134C226 113 245 96 266 84M213 137C225 162 242 179 266 190" strokeWidth="12" />
            <path d="M90 121C78 113 75 99 80 88" strokeWidth="4" opacity="0.75" />
          </>
        ) : isLow ? (
          <>
            <circle cx="174" cy="66" r="19" fill="currentColor" stroke="none" />
            <path d="M174 89C167 112 161 130 158 151M158 151C135 154 128 170 139 191M158 151C173 139 191 147 193 176C194 190 211 196 230 190M173 104C150 116 142 138 151 151M175 105C194 123 205 139 203 154" strokeWidth="13" />
            <path d="M143 191H113M230 190H262" strokeWidth="6" />
          </>
        ) : (
          <>
            <circle cx="180" cy={isDynamic ? 64 : 55} r="18" fill="currentColor" stroke="none" />
            <path
              d={isDynamic
                ? 'M180 84C176 111 170 128 162 146'
                : 'M180 76C176 101 171 124 166 145'}
              strokeWidth="15"
            />
            {isDynamic ? (
              <>
                <path d="M164 146C141 139 123 121 109 99M166 146C188 140 212 129 232 112" strokeWidth="12" />
                <path d="M162 146C148 165 140 187 133 208M165 146C187 162 208 177 232 199" strokeWidth="13" />
                <path d="M174 90C151 79 130 75 110 78M187 90C210 76 230 71 251 73" strokeWidth="10" />
              </>
            ) : (
              <>
                <path d="M173 98C154 99 143 117 142 144C141 158 138 172 134 184M177 98C197 103 211 119 211 142C211 158 214 173 221 184" strokeWidth="10" />
                <path d="M166 145C160 166 154 187 150 210M168 146C180 167 187 187 192 210" strokeWidth="12" />
                <path d="M134 184C127 188 120 192 115 197M221 184C230 188 238 191 246 193" strokeWidth="6" />
              </>
            )}
            {isBack && (
              <path d="M181 87C180 107 180 126 180 142" strokeWidth="2.4" opacity="0.5" strokeDasharray="4 6" />
            )}
            {isProp && (
              <>
                <rect x={isBack ? 216 : 107} y="115" width="48" height="58" rx="3" strokeWidth="3.5" opacity="0.64" transform={isBack ? 'rotate(8 240 144)' : 'rotate(-8 131 144)'} />
                <path d="M122 130H143M122 140H138" strokeWidth="2.2" opacity="0.55" />
              </>
            )}
          </>
        )}
      </g>
      <g opacity="0.46" fill="currentColor">
        <rect x="14" y="38" width="22" height="2" />
        <rect x="14" y="44" width="11" height="2" />
        <rect x="324" y="38" width="22" height="2" />
        <rect x="335" y="44" width="11" height="2" />
      </g>
    </svg>
  );
};

export default PoseGlyph;
