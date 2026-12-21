import { getAction, getShotActionLabel } from '@/pages/PhotoPlan/actionLibrary';
import type {
  Asset as PhotoAsset,
  ProjectDoc as PhotoProjectDoc,
  Shot as PhotoShot,
} from '@/pages/PhotoPlan/types';
import type {
  ProjectDoc as VideoProjectDoc,
  Shot as VideoShot,
} from '@/pages/VideoPlan/types';

export interface PlanMarkdownImportState {
  importedMarkdown: string;
  importedSource: string;
  importedAt: number;
}

function singleLine(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeAlt(value: string): string {
  return singleLine(value).replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
}

function safeMarkdownUrl(value: string): string {
  return value
    .trim()
    .replace(/ /g, '%20')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

function listText(values: string[] | undefined): string {
  return (values || []).map(singleLine).filter(Boolean).join('、');
}

function pushBullet(lines: string[], label: string, value: unknown) {
  const text = singleLine(value);
  if (text) lines.push(`- **${label}**：${text}`);
}

function formatSeconds(value: number): string {
  const seconds = Math.max(0, Math.round(Number(value) || 0));
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`;
}

function photoPoseCue(shot: PhotoShot, actionLabel: string): string {
  const action = getAction(shot.pose);
  let text = singleLine(shot.action);
  for (const separator of ['：', ':']) {
    const prefix = `${actionLabel}${separator}`;
    if (text.startsWith(prefix)) {
      text = text.slice(prefix.length).trim();
      break;
    }
  }
  return text || singleLine(action?.keyPoints) || '保持肩膀放松，视线给出明确方向。';
}

function photoCameraCue(shot: PhotoShot): string {
  const note = singleLine(shot.note);
  if (note) return note;
  const framing: Record<string, string> = {
    远景: '先用环境建立空间，人物放在三分线一侧',
    全景: '拍全身并留一点环境，头顶保留呼吸空间',
    中景: '带到腰部以上，注意肩线和手势不贴边',
    近景: '靠近面部与肩膀，背景保持干净',
    特写: '只留关键局部，对焦眼睛或手部细节',
  };
  return `${shot.focalLength}mm ${shot.angle}，${
    framing[shot.shotSize] || '给视线方向留出空间'
  }；连拍抓动作最舒展的一帧。`;
}

function orderedPhotoShots(project: PhotoProjectDoc, sceneId: string): PhotoShot[] {
  const scene = project.scenes.find((item) => item.id === sceneId);
  const byId = new Map(project.shots.map((shot) => [shot.id, shot]));
  const ordered: PhotoShot[] = [];
  const seen = new Set<string>();
  for (const id of scene?.shotIds || []) {
    const shot = byId.get(id);
    if (shot && shot.sceneId === sceneId && !seen.has(shot.id)) {
      ordered.push(shot);
      seen.add(shot.id);
    }
  }
  for (const shot of project.shots) {
    if (shot.sceneId === sceneId && !seen.has(shot.id)) {
      ordered.push(shot);
      seen.add(shot.id);
    }
  }
  return ordered;
}

function photoImageMarkdown(asset: PhotoAsset | undefined, alt: string): string {
  const url = singleLine(asset?.url || asset?.thumbUrl);
  if (!url) return '';
  return `![${safeAlt(alt)}](${safeMarkdownUrl(url)})`;
}

export function photoPlanToMarkdown(project: PhotoProjectDoc): string {
  const lines: string[] = [`# ${singleLine(project.title) || '拍照策划'}`, ''];
  const premise = singleLine(project.storyPremise);
  if (premise) lines.push(`> ${premise}`, '');

  lines.push('## 项目设定', '');
  pushBullet(lines, '策划类型', '故事感拍照策划');
  pushBullet(lines, '视觉风格', project.theme);
  pushBullet(
    lines,
    '季节 / 天气 / 时段',
    [project.season, project.weather, project.timePeriod].filter(Boolean).join(' · ')
  );
  pushBullet(lines, '预计时长', project.duration);
  pushBullet(lines, '情绪关键词', listText(project.mood));
  pushBullet(
    lines,
    '配色方案',
    project.colorPalette.map((color) => `\`${singleLine(color)}\``).join(' ')
  );
  pushBullet(lines, '光线规划', project.lightPlan);
  lines.push('');

  if (project.roles.length) {
    lines.push('## 角色卡', '');
    project.roles.forEach((role, index) => {
      lines.push(
        `### 角色 ${index + 1} · ${singleLine(role.name) || '未命名角色'}（${
          singleLine(role.gender) || '未指定'
        }）`,
        ''
      );
      pushBullet(lines, '身份', role.identity);
      pushBullet(lines, '人物弧光', role.arc);
      pushBullet(lines, '服装', listText(role.wardrobe));
      pushBullet(lines, '随身道具', listText(role.props));
      pushBullet(lines, '情绪节拍', listText(role.emotionBeats));
      lines.push('');
    });
  }

  lines.push('## 拍摄剧本', '');
  const roleById = new Map(project.roles.map((role) => [role.id, role]));
  let actionIndex = 0;

  project.scenes.forEach((scene, sceneIndex) => {
    lines.push(`### 第 ${sceneIndex + 1} 场 · ${singleLine(scene.name) || '未命名场景'}`, '');
    pushBullet(lines, '地点', scene.location);
    pushBullet(lines, '时间', scene.time);
    pushBullet(lines, '天气', scene.weather);
    pushBullet(lines, '现场光线', scene.light);
    pushBullet(lines, '故事推进', scene.storyBeat);
    lines.push('');

    const shots = orderedPhotoShots(project, scene.id);
    if (!shots.length) {
      lines.push('_本场暂无镜头。_', '');
      return;
    }

    shots.forEach((shot) => {
      actionIndex += 1;
      const action = getAction(shot.pose);
      const actionLabel = getShotActionLabel(shot);
      const role = roleById.get(shot.roleId);
      const asset = shot.referenceAssetId
        ? project.assets[shot.referenceAssetId]
        : undefined;
      const image = photoImageMarkdown(
        asset,
        `动作 ${String(actionIndex).padStart(2, '0')} · ${actionLabel}`
      );
      const completed = shot.checked || shot.doneCount >= shot.count;

      lines.push(
        `#### 动作 ${String(actionIndex).padStart(2, '0')} · ${actionLabel}（${
          singleLine(action?.category) || singleLine(shot.movement) || '动作'
        }）`,
        ''
      );
      if (image) lines.push(image, '');
      pushBullet(lines, '出镜角色', role ? `${role.name}（${role.gender || '未指定'}）` : '');
      pushBullet(lines, '情绪', shot.emotion);
      pushBullet(
        lines,
        '镜头规格',
        `${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm · 建议 ${shot.count} 张`
      );
      pushBullet(lines, '模特摆姿', photoPoseCue(shot, actionLabel));
      pushBullet(lines, '摄影师怎么拍', photoCameraCue(shot));
      pushBullet(
        lines,
        '现场状态',
        completed ? '已完成' : `待完成（${shot.doneCount}/${shot.count}）`
      );
      lines.push('');
    });
  });

  lines.push('---', '', '> 由鱼梦工具 · 故事感拍照策划一键导入');
  return `${lines.join('\n').trim()}\n`;
}

function orderedVideoShots(project: VideoProjectDoc, sceneId: string): VideoShot[] {
  const scene = project.scenes.find((item) => item.id === sceneId);
  const byId = new Map(project.shots.map((shot) => [shot.id, shot]));
  const ordered: VideoShot[] = [];
  const seen = new Set<string>();
  for (const id of scene?.shotIds || []) {
    const shot = byId.get(id);
    if (shot && shot.sceneId === sceneId && !seen.has(shot.id)) {
      ordered.push(shot);
      seen.add(shot.id);
    }
  }
  for (const shot of project.shots) {
    if (shot.sceneId === sceneId && !seen.has(shot.id)) {
      ordered.push(shot);
      seen.add(shot.id);
    }
  }
  return ordered;
}

export function videoPlanToMarkdown(project: VideoProjectDoc): string {
  const lines: string[] = [`# ${singleLine(project.title) || '视频策划'}`, ''];
  const premise = singleLine(project.storyPremise);
  if (premise) lines.push(`> ${premise}`, '');

  lines.push('## 项目设定', '');
  pushBullet(lines, '策划类型', `视频策划 · ${project.videoType}`);
  pushBullet(lines, '画幅', project.aspectRatio);
  pushBullet(lines, '视觉风格', project.theme);
  pushBullet(
    lines,
    '季节 / 天气 / 时段',
    [project.season, project.weather, project.timePeriod].filter(Boolean).join(' · ')
  );
  pushBullet(lines, '总时长', formatSeconds(project.totalDurationSec));
  pushBullet(lines, '情绪关键词', listText(project.mood));
  pushBullet(
    lines,
    '配色方案',
    project.colorPalette.map((color) => `\`${singleLine(color)}\``).join(' ')
  );
  pushBullet(lines, '光线计划', project.lightingPlan);
  pushBullet(lines, '声音计划', project.soundPlan);
  pushBullet(lines, '剪辑思路', project.editingPlan);
  lines.push('');

  if (project.roles.length) {
    lines.push('## 角色设定', '');
    project.roles.forEach((role, index) => {
      lines.push(
        `### 角色 ${index + 1} · ${singleLine(role.name) || '未命名角色'}（${
          singleLine(role.gender) || '未指定'
        }）`,
        ''
      );
      pushBullet(lines, '身份', role.identity);
      pushBullet(lines, '外形', role.appearance);
      pushBullet(lines, '服装', listText(role.wardrobe));
      pushBullet(lines, '道具', listText(role.props));
      pushBullet(lines, '声音气质', role.voiceTone);
      pushBullet(lines, '人物弧光', role.arc);
      pushBullet(lines, '情绪节拍', listText(role.emotionBeats));
      lines.push('');
    });
  }

  lines.push('## 分镜与现场执行', '');
  const roleById = new Map(project.roles.map((role) => [role.id, role]));
  let shotIndex = 0;

  project.scenes.forEach((scene, scenePosition) => {
    lines.push(
      `### 第 ${scenePosition + 1} 场 · ${singleLine(scene.name) || '未命名场景'}`,
      ''
    );
    pushBullet(lines, '地点', [scene.intExt, scene.location].filter(Boolean).join(' · '));
    pushBullet(lines, '时间', scene.time);
    pushBullet(lines, '天气', scene.weather);
    pushBullet(lines, '氛围', scene.atmosphere);
    pushBullet(lines, '预计时长', formatSeconds(scene.durationSec));
    pushBullet(lines, '故事推进', scene.storyBeat);
    pushBullet(lines, '动作概括', scene.actionSummary);
    lines.push('');

    const shots = orderedVideoShots(project, scene.id);
    if (!shots.length) {
      lines.push('_本场暂无镜头。_', '');
      return;
    }

    shots.forEach((shot) => {
      shotIndex += 1;
      const primaryRoleName =
        roleById.get(shot.primaryRoleId)?.name ||
        roleById.get(shot.roleIds[0] || '')?.name ||
        '角色';
      lines.push(
        `#### 镜头 ${String(shotIndex).padStart(2, '0')} · ${
          singleLine(shot.title) || '未命名镜头'
        }`,
        ''
      );
      pushBullet(
        lines,
        '镜头规格',
        `${shot.durationSec} 秒 · ${shot.shotSize} · ${shot.cameraAngle} · ${shot.cameraMovement} · ${shot.focalLength}mm`
      );
      pushBullet(
        lines,
        '出镜角色',
        shot.roleIds
          .map((id) => roleById.get(id)?.name)
          .filter(Boolean)
          .join('、') || primaryRoleName
      );
      pushBullet(lines, '机位位置', shot.cameraPosition);
      pushBullet(
        lines,
        '相机站位',
        `(${shot.blocking.cameraX}, ${shot.blocking.cameraY}) · 朝向 ${shot.blocking.cameraFacing} · FOV ${shot.blocking.fov}°`
      );
      if (shot.blocking.subjects.length) {
        lines.push('- **人物站位**：');
        shot.blocking.subjects.forEach((subject) => {
          const name = roleById.get(subject.roleId)?.name || '角色';
          const movement = singleLine(subject.movement);
          lines.push(
            `  - ${name}：(${subject.x}, ${subject.y})，朝向 ${subject.facing}${
              movement ? `，${movement}` : ''
            }`
          );
        });
      }
      pushBullet(lines, '角色动作', shot.action);
      pushBullet(
        lines,
        '表情与眼神',
        [shot.expression, shot.expressionCue].filter(Boolean).join(' · ')
      );
      if (shot.dialogue.length) {
        lines.push('- **台词**：');
        shot.dialogue.forEach((line) => {
          const roleName = roleById.get(line.roleId)?.name || '角色';
          const delivery = singleLine(line.delivery);
          lines.push(
            `  - **${roleName}**（${line.emotion}${
              delivery ? ` / ${delivery}` : ''
            }）：${singleLine(line.text)}`
          );
        });
      } else {
        lines.push('- **台词**：无');
      }
      pushBullet(lines, '声音设计', shot.sound);
      pushBullet(lines, '光线', shot.lighting);
      pushBullet(lines, '构图与调度提示', shot.note);
      pushBullet(
        lines,
        '现场状态',
        `${shot.checked ? '已完成' : '待完成'}（${shot.completedTakes}/${shot.plannedTakes} 条）`
      );
      lines.push('');
    });
  });

  lines.push('---', '', '> 由鱼梦工具 · 视频策划一键导入');
  return `${lines.join('\n').trim()}\n`;
}
