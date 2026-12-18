export type CutoutDevice = 'gpu' | 'cpu';

export interface CutoutWorkerRequest {
  type: 'cutout';
  jobId: number;
  buffer: ArrayBuffer;
  mimeType: string;
  publicPath?: string;
}

export type CutoutWorkerResponse =
  | {
      type: 'progress';
      jobId: number;
      percent: number;
      label: string;
      device: CutoutDevice;
    }
  | {
      type: 'done';
      jobId: number;
      buffer: ArrayBuffer;
      device: CutoutDevice;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
    };
