import { z } from 'zod';
import { getCurrentSeason } from '@/common/planConditions';
import { getAction, inferMovement } from './actionLibrary';
import type { ProjectDoc } from './types';

export const SHOT_SIZES = ['远景', '全景', '中景', '近景', '特写'] as const;
export const ANGLE_PRESETS = [
  { value: '俯拍', label: '俯拍' },
  { value: '仰拍', label: '仰拍' },
  { value: '侧拍', label: '侧拍' },
  { value: '远景', label: '远景' },
  { value: '中景', label: '中景' },
  { value: '近景', label: '近景' },
  { value: '特写', label: '特写' },
  { value: '平视', label: '平视' },
  { value: '过肩', label: '过肩' },
  { value: '背影', label: '背影' },
  { value: '主观', label: '主观' },
] as const;
export const ANGLES = ANGLE_PRESETS.map((item) => item.value);
export const FOCAL_LENGTHS = [24, 35, 50, 85, 135] as const;
export const MIN_FOCAL_LENGTH = 8;
export const MAX_FOCAL_LENGTH = 1200;

const nonEmptyText = (max: number) =>
  z.string().trim().min(1).max(max);

export const roleSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: nonEmptyText(60),
  gender: z.string().trim().max(20).default('未指定'),
  identity: z.string().max(160).default(''),
  arc: z.string().max(400).default(''),
  wardrobe: z.array(z.string().max(80)).max(8).default([]),
  props: z.array(z.string().max(80)).max(8).default([]),
  emotionBeats: z.array(z.string().max(80)).max(8).default([]),
});

export const sceneSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: nonEmptyText(80),
  location: z.string().max(120).default(''),
  time: z.string().max(80).default(''),
  weather: z.string().max(80).default(''),
  light: z.string().max(240).default(''),
  storyBeat: z.string().max(500).default(''),
  shotIds: z.array(z.string()).default([]),
});

export const shotSchema = z.object({
  id: z.string().trim().min(1).max(64),
  sceneId: z.string().trim().min(1).max(64),
  roleId: z.string().trim().min(1).max(64),
  emotion: nonEmptyText(100),
  shotSize: z.enum(SHOT_SIZES),
  angle: nonEmptyText(40),
  focalLength: z
    .number()
    .int()
    .min(MIN_FOCAL_LENGTH)
    .max(MAX_FOCAL_LENGTH),
  pose: nonEmptyText(80),
  movement: z.string().trim().max(40).default(''),
  action: nonEmptyText(300),
  count: z.number().int().min(2).max(5),
  note: z.string().max(500).default(''),
  referenceAssetId: z.string().max(80).optional(),
  doneCount: z.number().int().min(0).default(0),
  checked: z.boolean().default(false),
});

export const assetSchema = z.object({
  id: z.string().min(1).max(80),
  url: z.string().max(1000),
  thumbUrl: z.string().max(1000).optional(),
});

export const shareSchema = z.object({
  readToken: z.string().default(''),
  collabToken: z.string().default(''),
  expiresAt: z.number().optional(),
});

export const projectDocSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    title: nonEmptyText(120),
    theme: z.string().max(60).default(''),
    season: z.string().max(32).default(''),
    weather: z.string().max(80).default(''),
    timePeriod: z.string().max(80).default(''),
    storyPremise: z.string().max(1200).default(''),
    mood: z.array(z.string().max(32)).max(10).default([]),
    colorPalette: z.array(z.string().max(24)).max(8).default([]),
    duration: z.string().max(60).default(''),
    lightPlan: z.string().max(1200).default(''),
    roles: z.array(roleSchema).min(1).max(12),
    scenes: z.array(sceneSchema).min(1).max(12),
    shots: z.array(shotSchema).max(120),
    assets: z.record(z.string(), assetSchema).default({}),
    share: shareSchema.default({ readToken: '', collabToken: '' }),
  })
  .superRefine((doc, ctx) => {
    const roleIds = new Set<string>();
    doc.roles.forEach((role, index) => {
      if (roleIds.has(role.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['roles', index, 'id'],
          message: `角色 id 重复：${role.id}`,
        });
      }
      roleIds.add(role.id);
    });
    const sceneIds = new Set<string>();
    doc.scenes.forEach((scene, index) => {
      if (sceneIds.has(scene.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scenes', index, 'id'],
          message: `场景 id 重复：${scene.id}`,
        });
      }
      sceneIds.add(scene.id);
    });
    const shotIds = new Set<string>();
    doc.shots.forEach((shot, index) => {
      if (shotIds.has(shot.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'id'],
          message: `镜头 id 重复：${shot.id}`,
        });
      }
      shotIds.add(shot.id);
      if (!roleIds.has(shot.roleId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'roleId'],
          message: '镜头绑定了不存在的角色',
        });
      }
      if (!sceneIds.has(shot.sceneId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'sceneId'],
          message: '镜头绑定了不存在的场景',
        });
      }
      if (!getAction(shot.pose)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'pose'],
          message: `动作不在动作库中：${shot.pose}`,
        });
      }
      if (shot.doneCount > shot.count) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'doneCount'],
          message: '已拍张数不能超过计划张数',
        });
      }
      if (shot.referenceAssetId && !doc.assets[shot.referenceAssetId]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shots', index, 'referenceAssetId'],
          message: '参考图不存在',
        });
      }
    });
  });

export function normalizeProjectDoc(input: ProjectDoc): ProjectDoc {
  const shots = input.shots.map((shot) => {
    const action = getAction(shot.pose);
    const normalizedPose = action?.id ?? shot.pose;
    const rawFocalLength = Number(shot.focalLength);
    const focalLength = Number.isFinite(rawFocalLength)
      ? Math.max(
          MIN_FOCAL_LENGTH,
          Math.min(MAX_FOCAL_LENGTH, Math.trunc(rawFocalLength))
        )
      : 50;
    return {
      ...shot,
      pose: normalizedPose,
      movement: String(shot.movement || '').trim() || inferMovement(normalizedPose),
      angle: String(shot.angle || '').trim() || '平视',
      focalLength,
      doneCount: Math.max(0, Math.min(shot.count, Math.trunc(shot.doneCount || 0))),
    };
  });
  const scenes = input.scenes.map((scene) => ({
    ...scene,
    shotIds: shots.filter((shot) => shot.sceneId === scene.id).map((shot) => shot.id),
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
    roles: input.roles.map((role) => ({
      ...role,
      gender: String(role.gender || '').trim() || '未指定',
      wardrobe: role.wardrobe ?? [],
      props: role.props ?? [],
      emotionBeats: role.emotionBeats ?? [],
    })),
    scenes,
    shots,
    assets: input.assets ?? {},
    share: input.share ?? { readToken: '', collabToken: '' },
  };
}

export function validateProjectDoc(raw: unknown):
  | { ok: true; data: ProjectDoc }
  | { ok: false; message: string } {
  const parsed = projectDocSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path?.length ? `${first.path.join('.')}：` : '';
    return {
      ok: false,
      message: `${path}${first?.message || '策划数据结构不符合 schema'}`,
    };
  }
  return {
    ok: true,
    data: normalizeProjectDoc(parsed.data as ProjectDoc),
  };
}
