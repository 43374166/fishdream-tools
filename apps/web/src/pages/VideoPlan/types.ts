import type { CharacterInput } from '@/common/planConditions';

export type ShotSize = '大远景' | '远景' | '全景' | '中景' | '近景' | '特写' | '大特写';
export type CameraAngle = '平视' | '俯拍' | '仰拍' | '过肩' | '主观' | '侧面' | '背影' | '顶拍';
export type CameraMovement = '固定' | '推镜' | '拉镜' | '摇镜' | '移镜' | '跟拍' | '环绕' | '升降' | '手持' | '变焦';
export type FocalLength = 18 | 24 | 35 | 50 | 85 | 135;
export type Expression =
  | '平静'
  | '克制'
  | '期待'
  | '紧张'
  | '开心'
  | '难过'
  | '惊讶'
  | '坚定'
  | '疲惫'
  | '温柔'
  | '愤怒'
  | '放松';
export type Direction = '上' | '右上' | '右' | '右下' | '下' | '左下' | '左' | '左上';
export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5';

export interface Role {
  id: string;
  name: string;
  gender: string;
  identity: string;
  appearance: string;
  wardrobe: string[];
  props: string[];
  voiceTone: string;
  arc: string;
  emotionBeats: string[];
}

export interface Scene {
  id: string;
  name: string;
  location: string;
  time: string;
  weather: string;
  intExt: string;
  atmosphere: string;
  storyBeat: string;
  actionSummary: string;
  durationSec: number;
  shotIds: string[];
}

export interface DialogueLine {
  id: string;
  roleId: string;
  text: string;
  emotion: Expression;
  delivery: string;
}

export interface BlockingSubject {
  roleId: string;
  x: number;
  y: number;
  facing: Direction;
  movement: string;
}

export interface Blocking {
  cameraX: number;
  cameraY: number;
  cameraFacing: Direction;
  fov: number;
  subjects: BlockingSubject[];
}

export interface Shot {
  id: string;
  sceneId: string;
  title: string;
  roleIds: string[];
  primaryRoleId: string;
  durationSec: number;
  shotSize: ShotSize;
  cameraAngle: CameraAngle;
  cameraMovement: CameraMovement;
  focalLength: FocalLength;
  cameraPosition: string;
  blocking: Blocking;
  action: string;
  expression: Expression;
  expressionCue: string;
  dialogue: DialogueLine[];
  sound: string;
  lighting: string;
  note: string;
  plannedTakes: number;
  completedTakes: number;
  checked: boolean;
}

export interface Asset {
  id: string;
  url: string;
}

export interface ShareDoc {
  readToken: string;
  collabToken: string;
  expiresAt?: number;
}

export interface ProjectDoc {
  id: string;
  title: string;
  videoType: string;
  theme: string;
  season: string;
  weather: string;
  timePeriod: string;
  storyPremise: string;
  mood: string[];
  colorPalette: string[];
  totalDurationSec: number;
  aspectRatio: AspectRatio;
  lightingPlan: string;
  soundPlan: string;
  editingPlan: string;
  roles: Role[];
  scenes: Scene[];
  shots: Shot[];
  assets: Record<string, Asset>;
  share: ShareDoc;
}

export interface GenerateInput {
  topic: string;
  season?: string;
  weather?: string;
  timePeriod?: string;
  characters?: CharacterInput[];
  videoType?: string;
  durationSec?: number;
  aspectRatio?: AspectRatio;
  peopleCount?: number;
  scenePreference?: string;
  mood?: string;
  theme?: string;
  wardrobe?: string;
  props?: string;
  dialogueStyle?: string;
}

export interface Quota {
  member: boolean;
  superAdmin: boolean;
  freeMonthlyAiLimit: number;
  memberMonthlyAiLimit?: number;
  monthlyAiLimit?: number;
  monthlyAiUsed: number;
  remainingAi: number;
  projectLimit: number;
  freeProjectLimit?: number;
  memberProjectLimit?: number;
  projectsUsed: number;
}

export interface GenerateResult {
  project: ProjectDoc;
  mode: 'ai' | 'template';
  fallback: boolean;
  warning?: string;
  quota: Quota;
  revision: number;
  updatedAt: string;
}

export interface ShareStatus {
  enabled: boolean;
  expiresAt?: number;
  allowReadOriginal: boolean;
}

export interface ProjectSummary {
  id: string;
  title: string;
  videoType: string;
  theme: string;
  topic: string;
  storyPremise: string;
  totalDurationSec: number;
  aspectRatio: string;
  roleCount: number;
  sceneCount: number;
  shotCount: number;
  doneCount: number;
  plannedCount: number;
  revision: number;
  mode: string;
  share: ShareStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail {
  project: ProjectDoc;
  revision: number;
  mode: string;
  lastEditedBy: string;
  share: ShareStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectListResult {
  projects: ProjectSummary[];
  quota: Quota;
}

export interface ShareResult {
  readToken: string;
  collabToken: string;
  expiresAt?: number;
  allowReadOriginal: boolean;
  readPath: string;
  collabPath: string;
  readUrl: string;
  collabUrl: string;
  readQrContent: string;
  collabQrContent: string;
}

export type SharePermission = 'read' | 'collaborate';
export type PlanPermission = 'owner' | SharePermission;

export interface ShareAccess {
  project: ProjectDoc;
  permission: SharePermission;
  revision: number;
  updatedAt: string;
  serverTime: number;
  expiresAt?: number;
}

export type WorkspaceView = 'script' | 'blocking' | 'field';

export type SyncState = 'synced' | 'saving' | 'offline' | 'dirty' | 'conflict' | 'error';

export interface PendingSnapshot {
  scope: string;
  project: ProjectDoc;
  permission: PlanPermission;
  revision: number;
  baseProject: ProjectDoc;
  nickname?: string;
  updatedAt: string;
  cachedAt: number;
  expiresAt?: number;
  dirty: boolean;
}
