import React, { useRef, useState } from 'react';
import {
  Upload,
  Button,
  Table,
  Progress,
  Space,
  Typography,
  Empty,
  Tag,
  Toast,
} from '@douyinfe/semi-ui';
import {
  IconUpload,
  IconDelete,
  IconPlayCircle,
  IconPause,
  IconCopy,
  IconFolderOpen,
} from '@douyinfe/semi-icons';
import { UploadEngine } from '@/utils/Upload/upload';
import { UPLOAD_WORKER_URL } from '@/utils/Upload/spawnWorker';
import type { UploadTask } from '@/utils/Upload/types';
import FilePicker from '@/components/FilePicker';
import type { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import type { TagColor } from '@douyinfe/semi-ui/lib/es/tag/interface';
import { useI18n } from '@/utils/i18n';

const { Text } = Typography;

const STATUS_TAG_COLOR: Record<UploadTask['status'], TagColor> = {
  waiting: 'grey',
  hashing: 'blue',
  uploading: 'blue',
  merging: 'cyan',
  paused: 'grey',
  success: 'green',
  instant: 'green',
  error: 'red',
};

// 分片状态颜色（分片级进度展示，动态值保留内联）
const CHUNK_COLOR: Record<string, string> = {
  pending: 'var(--semi-color-fill-1)',
  uploading: 'var(--semi-color-primary)',
  done: 'var(--semi-color-success)',
  skipped: 'var(--semi-color-warning)',
  error: 'var(--semi-color-danger)',
};

function formatSize(bytes: number): string {
  if (!bytes) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(size >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

const BigFileUpload: React.FC = () => {
  const { t } = useI18n();
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickedFiles, setPickedFiles] = useState<Api.System.FileInfo[]>([]);

  const statusText: Record<UploadTask['status'], string> = {
    waiting: t('upload.status.waiting'),
    hashing: t('upload.status.hashing'),
    uploading: t('upload.status.uploading'),
    merging: t('upload.status.merging'),
    paused: t('upload.status.paused'),
    success: t('upload.status.success'),
    instant: t('upload.status.instant'),
    error: t('upload.status.error'),
  };

  // 惰性创建引擎：onUpdate 把任务快照合并进状态
  const engineRef = useRef<UploadEngine | null>(null);
  const getEngine = () => {
    if (!engineRef.current) {
      engineRef.current = new UploadEngine({
        concurrency: 3,
        // 切片 worker 走 Blob 代理：静态资源在 CDN 上是跨域的，
        // 直接 new Worker(该地址) 会抛 SecurityError（大文件上传必现）
        workerUrl: UPLOAD_WORKER_URL,
        onUpdate: (snap) => {
          setTasks((prev) => {
            const idx = prev.findIndex((item) => item.id === snap.id);
            if (idx === -1) return [...prev, snap];
            const next = [...prev];
            next[idx] = snap;
            return next;
          });
        },
      });
    }
    return engineRef.current;
  };

  const engine = getEngine();

  // 文件选择：加入队列并立即开始（边切片边上传）
  const handleFileBeforeUpload = (before: BeforeUploadProps) => {
    const fileInstance = before.file.fileInstance;
    if (!fileInstance) return false;
    const [task] = engine.addFiles([fileInstance]);
    setTasks((prev) => [...prev, task]);
    engine.start(task.id);
    return false; // 阻止 Semi 默认上传
  };

  const handleStartAll = () => {
    tasks.forEach((task) => {
      if (['waiting', 'paused', 'error'].includes(task.status)) {
        engine.start(task.id);
      }
    });
  };

  const handlePauseAll = () => {
    tasks.forEach((task) => {
      if (['hashing', 'uploading'].includes(task.status)) {
        engine.pause(task.id);
      }
    });
  };

  const handleRemove = (task: UploadTask) => {
    engine.remove(task.id);
    setTasks((prev) => prev.filter((item) => item.id !== task.id));
  };

  const copyUrl = async (url: string) => {
    try {
      const fullUrl = /^https?:\/\//i.test(url) ? url : location.origin + url;
      await navigator.clipboard.writeText(fullUrl);
      Toast.success(t('upload.copied'));
    } catch {
      Toast.error(t('upload.copyFailed'));
    }
  };

  // 分片级进度格
  const renderChunkGrid = (task: UploadTask) => {
    const MAX_CELLS = 200;
    const cells: React.ReactNode[] = [];
    const showCount = Math.min(task.totalChunks, MAX_CELLS);
    for (let i = 0; i < showCount; i++) {
      const status = task.chunkStatus[i] || 'pending';
      cells.push(
        <span
          key={i}
          title={`分片 ${i}${status === 'skipped' ? '（服务端已存在）' : ''}`}
          className="inline-block w-2 h-2 rounded-0.5"
          style={{ background: CHUNK_COLOR[status] || CHUNK_COLOR.pending }}
        />
      );
    }
    return (
      <div className="grid grid-cols-[repeat(auto-fill,10px)] gap-0.5 max-w-90">
        {cells}
        {task.totalChunks > MAX_CELLS && (
          <Text type="tertiary" size="small">
            +{task.totalChunks - MAX_CELLS}
          </Text>
        )}
      </div>
    );
  };

  const columns = [
    {
      title: t('upload.columns.name'),
      dataIndex: 'name',
      key: 'name',
      render: (_: unknown, record: UploadTask) => (
        <div>
          <Text strong ellipsis={{ showTooltip: true }} className="max-w-55">
            {record.file.name}
          </Text>
          {record.result && (
            <div className="mt-1 flex items-center">
              <Tag
                size="small"
                color="green"
                className="!max-w-55 !overflow-hidden !text-ellipsis"
              >
                {record.result.url}
              </Tag>
              <Button
                icon={<IconCopy />}
                theme="borderless"
                size="small"
                onClick={() => copyUrl(record.result!.url)}
              />
            </div>
          )}
          {record.status === 'error' && (
            <div className="mt-1">
              <Text type="danger" size="small">
                {record.error}
              </Text>
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('upload.columns.size'),
      dataIndex: 'size',
      key: 'size',
      width: 100,
      render: (_: unknown, record: UploadTask) => formatSize(record.file.size),
    },
    {
      title: t('upload.columns.type'),
      key: 'type',
      width: 80,
      render: (_: unknown, record: UploadTask) =>
        record.file.name.split('.').pop()?.toUpperCase() || '-',
    },
    {
      title: t('upload.columns.chunkProgress'),
      key: 'chunks',
      width: 200,
      render: (_: unknown, record: UploadTask) => renderChunkGrid(record),
    },
    {
      title: t('upload.columns.progress'),
      key: 'progress',
      width: 200,
      render: (_: unknown, record: UploadTask) => (
        <div className="flex items-center gap-2">
          <Progress percent={record.progress} strokeWidth={12} showInfo={false} className="flex-1" />
          <Text size="small" className="w-9 text-right">
            {record.progress}%
          </Text>
        </div>
      ),
    },
    {
      title: t('upload.columns.status'),
      key: 'status',
      width: 90,
      render: (_: unknown, record: UploadTask) => (
        <Tag color={STATUS_TAG_COLOR[record.status]}>{statusText[record.status]}</Tag>
      ),
    },
    {
      title: t('upload.columns.action'),
      key: 'action',
      width: 120,
      render: (_: unknown, record: UploadTask) => (
        <Space>
          {['hashing', 'uploading'].includes(record.status) ? (
            <Button
              icon={<IconPause />}
              theme="borderless"
              type="primary"
              title={t('common.pause')}
              onClick={() => engine.pause(record.id)}
            />
          ) : (
            ['waiting', 'paused', 'error'].includes(record.status) && (
              <Button
                icon={<IconPlayCircle />}
                theme="borderless"
                type="primary"
                title={record.status === 'error' ? t('common.retry') : t('common.start')}
                onClick={() => engine.start(record.id)}
              />
            )
          )}
          <Button
            icon={<IconDelete />}
            theme="borderless"
            type="danger"
            title={t('common.delete')}
            onClick={() => handleRemove(record)}
          />
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6">
      <Upload
        draggable
        multiple
        action=""
        beforeUpload={handleFileBeforeUpload}
        showUploadList={false}
        className="!mb-6"
      >
        <div className="p-10 text-center">
          <IconUpload size="extra-large" />
          <Text className="block mt-2">{t('upload.dragHint')}</Text>
          <Text type="tertiary" size="small" className="block mt-1">
            {t('upload.dragTip')}
          </Text>
        </div>
      </Upload>

      <Space className="!mb-4">
        <Button type="primary" icon={<IconPlayCircle />} onClick={handleStartAll}>
          {t('upload.startAll')}
        </Button>
        <Button icon={<IconPause />} onClick={handlePauseAll}>
          {t('upload.pauseAll')}
        </Button>
        <Button icon={<IconFolderOpen />} onClick={() => setPickerVisible(true)}>
          {t('upload.openLibrary')}
        </Button>
      </Space>

      <Table
        columns={columns}
        dataSource={tasks}
        rowKey="id"
        pagination={false}
        empty={<Empty description={t('upload.empty')} />}
      />

      {/* 已选文件（文件库弹框返回结果） */}
      {pickedFiles.length > 0 && (
        <div className="mt-4">
          <Text strong>
            {t('upload.pickedFiles')}（{pickedFiles.length}）
          </Text>
          <div className="flex flex-col gap-2 mt-2">
            {pickedFiles.map((file) => (
              <div key={file.id} className="flex items-center gap-2">
                {file.mimeType?.startsWith('image/') && (
                  <img
                    src={file.url}
                    alt={file.fileName}
                    className="w-10 h-10 object-cover rounded-1"
                  />
                )}
                <Text>{file.fileName}</Text>
                <Text type="tertiary" size="small" className="max-w-80 truncate">
                  {file.url}
                </Text>
                <Button icon={<IconCopy />} theme="borderless" size="small" onClick={() => copyUrl(file.url)} />
              </div>
            ))}
          </div>
        </div>
      )}

      <FilePicker
        visible={pickerVisible}
        onCancel={() => setPickerVisible(false)}
        onConfirm={(files) => {
          setPickedFiles(files);
          setPickerVisible(false);
          Toast.success(t('upload.pickedToast', { count: files.length }));
        }}
      />
    </div>
  );
};

export default BigFileUpload;
