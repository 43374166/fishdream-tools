import type { CharacterInput } from '@/common/planConditions';

export type ShotSize = '远景' | '全景' | '中景' | '近景' | '特写';
export type Angle = string;
export type FocalLength = number;

export type ShotSizeValue = ShotSize;
export type AngleValue = Angle;
export type FocalLengthValue = FocalLength;

export interface Role {
  id: string;
  name: string;
  gender: string;
  identity: string;
  arc: string;
  wardrobe: string[];
  props: string[];
  emotionBeats: string[];
}

export interface Scene {
  id: string;
  name: string;
  location: string;
  time: string;
  weather: string;
  light: string;
  storyBeat: string;
  shotIds: string[];
}

export interface Shot {
  id: string;
  sceneId: string;
  roleId: string;
  emotion: string;
  shotSize: ShotSize;
  angle: Angle;
  focalLength: FocalLength;
  pose: string;
  movement: string;
  action: string;
  count: number;
  note: string;
  referenceAssetId?: string;
  doneCount: number;
  checked: boolean;
}

export interface Asset {
  id: string;
  url: string;
  thumbUrl?: string;
}

export interface ShareDoc {
  readToken: string;
  collabToken: string;
  expiresAt?: number;
}

export interface ProjectDoc {
  id: string;
  title: string;
  theme: string;
  season: string;
  weather: string;
  timePeriod: string;
  storyPremise: string;
  mood: string[];
  colorPalette: string[];
  duration: string;
  lightPlan: string;
  roles: Role[];
  scenes: Scene[];
  shots: Shot[];
  assets: Record<string, Asset>;
  share: ShareDoc;
}

export interface GenerateInput {
  topic: string;
  /** 用户填写的剧情主线；为空时才由 AI 或模板补全。 */
  story?: string;
  season?: string;
  weather?: string;
  timePeriod?: string;
  characters?: CharacterInput[];
  peopleCount?: number;
  duration?: string;
  scenePreference?: string;
  mood?: string;
  theme?: string;
  wardrobe?: string;
  props?: string;
  /** 动作偏好：站/蹲/坐/躺/趴/走/跑/跳 或自定义动作 */
  actions?: string[];
  /** 拍摄角度偏好：俯拍/仰拍/侧拍/远景/中景/近景/特写等或自定义角度 */
  angles?: string[];
  /** 用户实际拥有的镜头焦段（mm）；为空时使用默认搭配 */
  focalLengths?: number[];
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
  usage?: {
    promptTokens: number;
    completionTokens: number;
    model: string;
  };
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
  theme: string;
  topic: string;
  storyPremise: string;
  roleCount: number;
  sceneCount: number;
  shotCount: number;
  plannedCount: number;
  doneCount: number;
  revision: number;
  mode: string;
  share: ShareStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail {
  project: ProjectDoc;
  revision: number;
  mode: 'ai' | 'template' | string;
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

export interface AssetUploadResult {
  asset: Asset;
  revision: number;
  updatedAt: string;
}

export type WorkspaceView = 'script' | 'storyboard' | 'field';

export type SyncState =
  | 'synced'
  | 'saving'
  | 'offline'
  | 'dirty'
  | 'conflict'
  | 'error';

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
