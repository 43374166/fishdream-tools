// FilePicker 公共文件选择弹框：上传 / 浏览 / 搜索 / 类型筛选 / 多选（样式统一 UnoCSS）
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Button,
  Input,
  Tabs,
  Pagination,
  Spin,
  Empty,
  Upload,
  Progress,
  Tag,
  Typography,
  Notification,
} from '@douyinfe/semi-ui';
import {
  IconUpload,
  IconSearch,
  IconFile,
  IconMusic,
  IconVideo,
  IconImage,
  IconPlayCircle,
  IconPause,
  IconDelete,
} from '@douyinfe/semi-icons';
import { getFileList } from '@/api/System/upload';
import { UploadEngine } from '@/utils/Upload/upload';
import { UPLOAD_WORKER_URL } from '@/utils/Upload/spawnWorker';
import type { UploadTask } from '@/utils/Upload/types';
import { useI18n } from '@/utils/i18n';

export type FileTypeFilter = 'all' | 'image' | 'video' | 'audio' | 'file';

export interface FilePickerProps {
  visible: boolean;
  onCancel: () => void;
  /** 确认选择，返回文件信息列表 */
  onConfirm: (files: Api.System.FileInfo[]) => void;
  /** 是否多选，默认 true */
  multiple?: boolean;
  /** 初始类型过滤 */
  type?: FileTypeFilter;
  /** 可选类型 tab（默认全部） */
  allowTypes?: FileTypeFilter[];
  /** 最多选择数量，默认 9 */
  maxCount?: number;
  title?: string;
  /** 是否显示上传 tab，默认 true */
  showUpload?: boolean;
  pageSize?: number;
}

const { Text } = Typography;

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

interface PendingCallbacks {
  onProgress: (e?: { total: number; loaded: number }) => void;
  onSuccess: (response: unknown) => void;
  onError: (userXhr: { status?: number }) => void;
}

const FilePicker: React.FC<FilePickerProps> = ({
  visible,
  onCancel,
  onConfirm,
  multiple = true,
  type: initialType = 'all',
  allowTypes,
  maxCount = 9,
  title,
  showUpload = true,
  pageSize = 12,
}) => {
  const { t } = useI18n();

  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>(initialType);
  const [keyword, setKeyword] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [rows, setRows] = useState<Api.System.FileInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Api.System.FileInfo[]>([]);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);

  const engineRef = useRef<UploadEngine | null>(null);
  const callbacksRef = useRef<Map<string, PendingCallbacks>>(new Map());

  const typeTabs: { key: FileTypeFilter; text: string }[] = [
    { key: 'all', text: t('common.all') },
    { key: 'image', text: t('common.image') },
    { key: 'video', text: t('common.video') },
    { key: 'audio', text: t('common.audio') },
    { key: 'file', text: t('common.file') },
  ];
  const tabs = allowTypes ? typeTabs.filter((item) => allowTypes.includes(item.key)) : typeTabs;

  // 文件库查询
  const loadLibrary = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const { data } = await getFileList({
          pageNum,
          pageSize,
          keyword: keyword.trim() || undefined,
          type: typeFilter,
        });
        setRows(data?.rows ?? []);
        setTotal(data?.total ?? 0);
      } catch {
        // 全局错误提示已处理
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pageNum, pageSize, keyword, typeFilter]
  );

  // 始终指向最新的 loadLibrary（引擎回调闭包内使用）
  const loadLibraryRef = useRef(loadLibrary);
  loadLibraryRef.current = loadLibrary;

  // 惰性创建引擎（onUpdate 同时驱动 Semi customRequest 回调和任务列表）
  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new UploadEngine({
        concurrency: 3,
        // 切片 worker 走 Blob 代理：静态资源在 CDN 上是跨域的，
        // 直接 new Worker(该地址) 会抛 SecurityError（大文件上传必现）
        workerUrl: UPLOAD_WORKER_URL,
        onUpdate: (snap: UploadTask) => {
          setUploadTasks((prev) => {
            const idx = prev.findIndex((item) => item.id === snap.id);
            if (idx === -1) return [...prev, snap];
            const next = [...prev];
            next[idx] = snap;
            return next;
          });

          const cb = callbacksRef.current.get(snap.id);
          if (cb) {
            cb.onProgress({
              total: snap.file.size,
              loaded: Math.round((snap.file.size * snap.progress) / 100),
            });
            if (snap.status === 'success' || snap.status === 'instant') {
              cb.onSuccess(snap.result);
              callbacksRef.current.delete(snap.id);
              loadLibraryRef.current(true);
            } else if (snap.status === 'error') {
              cb.onError({ status: 0 });
              callbacksRef.current.delete(snap.id);
            }
          }
        },
      });
    }
    return engineRef.current;
  }, []);

  useEffect(() => {
    if (visible) {
      setTab('library');
      setTypeFilter(initialType);
      setKeyword('');
      setPageNum(1);
      setSelected([]);
      loadLibrary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (visible) {
      loadLibrary();
    }
  }, [pageNum, typeFilter, loadLibrary, visible]);

  const toggleFile = (file: Api.System.FileInfo) => {
    setSelected((prev) => {
      const exists = prev.some((f) => f.id === file.id);
      if (exists) {
        return prev.filter((f) => f.id !== file.id);
      }
      if (!multiple) {
        return [file];
      }
      if (prev.length >= maxCount) {
        Notification.warning({ title: t('filePicker.maxWarning', { count: maxCount }), duration: 2 });
        return prev;
      }
      return [...prev, file];
    });
  };

  const handleConfirm = () => {
    if (selected.length === 0) return;
    onConfirm(selected);
  };

  // Semi Upload customRequest：接入上传引擎
  const customRequest = ({
    fileInstance,
    onProgress,
    onSuccess,
    onError,
  }: {
    fileInstance: File;
    onProgress: (e?: { total: number; loaded: number }) => void;
    onSuccess: (response: unknown) => void;
    onError: (userXhr: { status?: number }) => void;
  }) => {
    const engine = getEngine();
    const [task] = engine.addFiles([fileInstance]);
    callbacksRef.current.set(task.id, { onProgress, onSuccess, onError });
    engine.start(task.id);
  };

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

  const renderCard = (file: Api.System.FileInfo) => {
    const isImage = file.mimeType?.startsWith('image/');
    const isVideo = file.mimeType?.startsWith('video/');
    const isAudio = file.mimeType?.startsWith('audio/');
    const checked = selected.some((f) => f.id === file.id);

    return (
      <div
        key={file.id}
        onClick={() => toggleFile(file)}
        className={`overflow-hidden rounded-2 cursor-pointer border border-solid transition-all duration-200 bg-[var(--semi-color-bg-0)] ${
          checked
            ? 'border-[var(--semi-color-primary)] ring-2 ring-[var(--semi-color-primary-light-hover)]'
            : 'border-[var(--semi-color-border)] hover:border-[var(--semi-color-primary)] hover:shadow-md'
        }`}
      >
        <div className="relative h-25 flex items-center justify-center bg-[var(--semi-color-fill-0)]">
          {isImage ? (
            <img src={file.url} alt={file.fileName} loading="lazy" className="w-full h-full object-cover block" />
          ) : isVideo ? (
            <video src={file.url} muted preload="metadata" className="w-full h-full object-cover block" />
          ) : isAudio ? (
            <IconMusic size="extra-large" className="text-[var(--semi-color-text-2)]" />
          ) : (
            <IconFile size="extra-large" className="text-[var(--semi-color-text-2)]" />
          )}
          {checked && (
            <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[var(--semi-color-primary)] text-white flex-center text-xs">
              ✓
            </div>
          )}
          {(isImage || isVideo) && (
            <span className="absolute right-1.5 bottom-1.5 text-white drop-shadow">
              {isImage ? <IconImage /> : <IconVideo />}
            </span>
          )}
        </div>
        <div className="p-2 flex flex-col gap-0.5">
          <Text ellipsis={{ showTooltip: true }} className="text-13px max-w-full">
            {file.fileName}
          </Text>
          <Text type="tertiary" size="small">
            {formatSize(file.fileSize)}
          </Text>
        </div>
      </div>
    );
  };

  const renderUploadTask = (task: UploadTask) => (
    <div key={task.id} className="p-3 border border-solid border-[var(--semi-color-border)] rounded-2">
      <div className="flex items-center gap-2 mb-1">
        <Text ellipsis={{ showTooltip: true }} className="flex-1">
          {task.file.name}
        </Text>
        <Tag
          color={
            task.status === 'success' || task.status === 'instant'
              ? 'green'
              : task.status === 'error'
                ? 'red'
                : task.status === 'paused'
                  ? 'grey'
                  : 'blue'
          }
          size="small"
        >
          {statusText[task.status]}
        </Tag>
        <Button
          icon={
            task.status === 'uploading' || task.status === 'hashing' ? (
              <IconPause />
            ) : (
              <IconPlayCircle />
            )
          }
          theme="borderless"
          size="small"
          onClick={() => {
            if (task.status === 'uploading' || task.status === 'hashing') {
              engineRef.current?.pause(task.id);
            } else if (['paused', 'error', 'waiting'].includes(task.status)) {
              engineRef.current?.start(task.id);
            }
          }}
        />
        <Button
          icon={<IconDelete />}
          theme="borderless"
          type="danger"
          size="small"
          onClick={() => engineRef.current?.remove(task.id)}
        />
      </div>
      <Progress percent={task.progress} size="small" showInfo={task.status === 'merging'} />
    </div>
  );

  return (
    <Modal
      visible={visible}
      onCancel={onCancel}
      title={title || t('filePicker.title')}
      width={880}
      footer={
        <div className="flex justify-between items-center">
          <Text type="tertiary">
            {multiple
              ? `${t('filePicker.selected')} ${selected.length} / ${maxCount}`
              : selected.length > 0
                ? t('filePicker.selected')
                : t('filePicker.notSelected')}
          </Text>
          <div>
            <Button onClick={onCancel} className="mr-2">
              {t('common.cancel')}
            </Button>
            <Button type="primary" disabled={selected.length === 0} onClick={handleConfirm}>
              {t('common.confirm')}
            </Button>
          </div>
        </div>
      }
    >
      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as 'library' | 'upload')}
        tabList={
          showUpload
            ? [
                { tab: t('filePicker.library'), itemKey: 'library' },
                { tab: t('filePicker.uploadTab'), itemKey: 'upload' },
              ]
            : [{ tab: t('filePicker.library'), itemKey: 'library' }]
        }
      />

      {tab === 'library' ? (
        <div>
          <div className="flex items-center justify-between gap-3 mb-4">
            <Tabs
              type="button"
              size="small"
              activeKey={typeFilter}
              onChange={(key) => {
                setTypeFilter(key as FileTypeFilter);
                setPageNum(1);
              }}
              tabList={tabs.map((item) => ({ tab: item.text, itemKey: item.key }))}
            />
            <Input
              prefix={<IconSearch />}
              placeholder={t('filePicker.search')}
              value={keyword}
              onChange={(value) => setKeyword(value)}
              onEnterPress={() => {
                setPageNum(1);
                loadLibrary();
              }}
              showClear
              className="w-55"
            />
          </div>

          <Spin spinning={loading}>
            {rows.length === 0 && !loading ? (
              <Empty description={t('filePicker.empty')} className="py-12" />
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 max-h-[420px] overflow-auto p-0.5">
                {rows.map(renderCard)}
              </div>
            )}
          </Spin>

          <div className="flex justify-end mt-4">
            <Pagination
              size="small"
              total={total}
              pageSize={pageSize}
              currentPage={pageNum}
              onChange={(page) => setPageNum(page)}
              showSizeChanger={false}
            />
          </div>
        </div>
      ) : (
        <div>
          <Upload
            draggable
            multiple
            action=""
            customRequest={customRequest as never}
            showUploadList={false}
          >
            <div className="p-8 text-center border border-dashed border-[var(--semi-color-border)] rounded-2 flex flex-col items-center gap-1 text-[var(--semi-color-text-2)] cursor-pointer transition-all duration-200 hover:border-[var(--semi-color-primary)] hover:text-[var(--semi-color-primary)]">
              <IconUpload size="extra-large" />
              <Text className="mt-2">{t('filePicker.dropHint')}</Text>
              <Text type="tertiary" size="small">
                {t('filePicker.dropTip')}
              </Text>
            </div>
          </Upload>

          {uploadTasks.length > 0 && (
            <div className="mt-4 flex flex-col gap-3 max-h-80 overflow-auto">
              {uploadTasks.map(renderUploadTask)}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};

export default FilePicker;
