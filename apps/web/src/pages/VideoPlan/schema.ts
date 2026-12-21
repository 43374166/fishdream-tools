import { z } from 'zod';
import { getCurrentSeason } from '@/common/planConditions';
import type { ProjectDoc } from './types';

export const VIDEO_SHOT_SIZES = ['大远景', '远景', '全景', '中景', '近景', '特写', '大特写'] as const;
export const VIDEO_CAMERA_ANGLES = ['平视', '俯拍', '仰拍', '过肩', '主观', '侧面', '背影', '顶拍'] as const;
export const VIDEO_CAMERA_MOVEMENTS = ['固定', '推镜', '拉镜', '摇镜', '移镜', '跟拍', '环绕', '升降', '手持', '变焦'] as const;
export const VIDEO_FOCAL_LENGTHS = [18, 24, 35, 50, 85, 135] as const;
export const VIDEO_EXPRESSIONS = ['平静', '克制', '期待', '紧张', '开心', '难过', '惊讶', '坚定', '疲惫', '温柔', '愤怒', '放松'] as const;
export const VIDEO_DIRECTIONS = ['上', '右上', '右', '右下', '下', '左下', '左', '左上'] as const;
export const VIDEO_ASPECT_RATIOS = ['9:16', '16:9', '1:1', '4:5'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const expressionSchema = z.enum(VIDEO_EXPRESSIONS);
const directionSchema = z.enum(VIDEO_DIRECTIONS);

const roleSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: text(60),
  gender: z.string().trim().max(20).default('未指定'),
  identity: z.string().max(180).default(''),
  appearance: z.string().max(300).default(''),
  wardrobe: z.array(z.string().max(80)).max(10).default([]),
  props: z.array(z.string().max(80)).max(10).default([]),
  voiceTone: z.string().max(120).default(''),
  arc: z.string().max(500).default(''),
  emotionBeats: z.array(z.string().max(80)).max(10).default([]),
});

const sceneSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: text(80),
  location: text(140),
  time: z.string().max(80).default(''),
  weather: z.string().max(80).default(''),
  intExt: z.string().max(20).default(''),
  atmosphere: z.string().max(200).default(''),
  storyBeat: text(600),
  actionSummary: z.string().max(600).default(''),
  durationSec: z.number().int().min(1).max(300),
  shotIds: z.array(z.string()).default([]),
});

const dialogueSchema = z.object({
  id: z.string().min(1).max(64),
  roleId: z.string().min(1).max(64),
  text: text(500),
  emotion: expressionSchema,
  delivery: z.string().max(180).default(''),
});

const subjectSchema = z.object({
  roleId: z.string().min(1).max(64),
  x: z.number().int().min(0).max(100),
  y: z.number().int().min(0).max(100),
  facing: directionSchema,
  movement: z.string().max(160).default(''),
});

const blockingSchema = z.object({
  cameraX: z.number().int().min(0).max(100),
  cameraY: z.number().int().min(0).max(100),
  cameraFacing: directionSchema,
  fov: z.number().int().min(25).max(110),
  subjects: z.array(subjectSchema).min(1),
});

export const videoShotSchema = z.object({
  id: z.string().trim().min(1).max(64),
  sceneId: z.string().trim().min(1).max(64),
  title: text(100),
  roleIds: z.array(z.string()).min(1).max(6),
  primaryRoleId: z.string().trim().min(1).max(64),
  durationSec: z.number().int().min(1).max(60),
  shotSize: z.enum(VIDEO_SHOT_SIZES),
  cameraAngle: z.enum(VIDEO_CAMERA_ANGLES),
  cameraMovement: z.enum(VIDEO_CAMERA_MOVEMENTS),
  focalLength: z.union([z.literal(18), z.literal(24), z.literal(35), z.literal(50), z.literal(85), z.literal(135)]),
  cameraPosition: z.string().max(300).default(''),
  blocking: blockingSchema,
  action: text(600),
  expression: expressionSchema,
  expressionCue: z.string().max(300).default(''),
  dialogue: z.array(dialogueSchema).max(8).default([]),
  sound: z.string().max(400).default(''),
  lighting: z.string().max(300).default(''),
  note: z.string().max(600).default(''),
  plannedTakes: z.number().int().min(1).max(5).default(2),
  completedTakes: z.number().int().min(0).max(5).default(0),
  checked: z.boolean().default(false),
});

export const videoProjectSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    title: text(120),
    videoType: text(40),
    theme: z.string().max(120).default(''),
    season: z.string().max(32).default(''),
    weather: z.string().max(80).default(''),
    timePeriod: z.string().max(80).default(''),
    storyPremise: z.string().max(1400).default(''),
    mood: z.array(z.string().max(32)).max(10).default([]),
    colorPalette: z.array(z.string().max(24)).max(8).default([]),
    totalDurationSec: z.number().int().min(5).max(600),
    aspectRatio: z.enum(VIDEO_ASPECT_RATIOS),
    lightingPlan: z.string().max(1400).default(''),
    soundPlan: z.string().max(1400).default(''),
    editingPlan: z.string().max(1800).default(''),
    roles: z.array(roleSchema).min(1).max(12),
    scenes: z.array(sceneSchema).min(1).max(12),
    shots: z.array(videoShotSchema).max(60),
    assets: z.record(z.string(), z.object({ id: z.string(), url: z.string() })).default({}),
    share: z.object({ readToken: z.string().default(''), collabToken: z.string().default(''), expiresAt: z.number().optional() }).default({ readToken: '', collabToken: '' }),
  })
  .superRefine((doc, ctx) => {
    const roleIds = new Set(doc.roles.map((role) => role.id));
    const sceneIds = new Set(doc.scenes.map((scene) => scene.id));
    const seenShots = new Set<string>();
    doc.shots.forEach((shot, index) => {
      const fail = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shots', index, ...path] as any, message });
      if (seenShots.has(shot.id)) fail(['id'], '镜头 id 重复');
      seenShots.add(shot.id);
      if (!sceneIds.has(shot.sceneId)) fail(['sceneId'], '镜头绑定了不存在的场景');
      if (!shot.roleIds.includes(shot.primaryRoleId)) fail(['primaryRoleId'], '主角色不在镜头角色中');
      shot.roleIds.forEach((id) => {
        if (!roleIds.has(id)) fail(['roleIds'], `角色不存在：${id}`);
      });
      shot.dialogue.forEach((line, lineIndex) => {
        if (!shot.roleIds.includes(line.roleId)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shots', index, 'dialogue', lineIndex, 'roleId'], message: '台词角色不在本镜头中' });
        }
      });
      const subjectIds = shot.blocking.subjects.map((item) => item.roleId);
      if (new Set(subjectIds).size !== subjectIds.length) fail(['blocking', 'subjects'], '站位角色重复');
      shot.roleIds.forEach((id) => {
        if (!subjectIds.includes(id)) fail(['blocking', 'subjects'], `缺少角色站位：${id}`);
      });
      if (shot.dialogue.length > 0 && !shot.roleIds.some((id) => roleIds.has(id))) {
        fail(['dialogue'], '台词角色无效');
      }
    });
  });

export function normalizeVideoDoc(input: ProjectDoc): ProjectDoc {
  const shots = input.shots.map((shot) => ({
    ...shot,
    completedTakes: Math.max(0, Math.min(shot.plannedTakes, Math.trunc(shot.completedTakes || 0))),
    dialogue: (shot.dialogue || []).map((line, index) => ({
      ...line,
      id: line.id || `dlg_${shot.id}_${index + 1}`,
    })),
  }));
  return {
    ...input,
    season: String(input.season || '').trim() || getCurrentSeason(),
    weather:
      String(input.weather || '').trim() ||
      String(input.scenes?.[0]?.weather || '').trim(),
    timePeriod:
      String(input.timePeriod || '').trim() ||
      String(input.scenes?.[0]?.time || '').trim(),
    editingPlan: String(input.editingPlan || '').trim(),
    roles: (input.roles || []).map((role) => ({
      ...role,
      gender: String(role.gender || '').trim() || '未指定',
      wardrobe: role.wardrobe || [],
      props: role.props || [],
      emotionBeats: role.emotionBeats || [],
    })),
    scenes: (input.scenes || []).map((scene) => ({
      ...scene,
      shotIds: shots.filter((shot) => shot.sceneId === scene.id).map((shot) => shot.id),
    })),
    shots,
    assets: input.assets || {},
    share: input.share || { readToken: '', collabToken: '' },
  };
}

export function validateVideoProject(raw: unknown):
  | { ok: true; data: ProjectDoc }
  | { ok: false; message: string } {
  const parsed = videoProjectSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: `${issue?.path?.join('.') || ''} ${issue?.message || '视频数据结构无效'}`.trim() };
  }
  return { ok: true, data: normalizeVideoDoc(parsed.data as ProjectDoc) };
}
