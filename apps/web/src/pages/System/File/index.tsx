import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Progress,
  Spin,
  Tabs,
  Tag,
  Toast,
  Typography,
  Upload,
  VideoPlayer,
} from '@douyinfe/semi-ui';
import {
  IconCopy,
  IconDelete,
  IconFile,
  IconImage,
  IconMusic,
  IconRefresh,
  IconRestart,
  IconSearch,
  IconUpload,
  IconVideo,
} from '@douyinfe/semi-icons';
import { getFileList, deleteFile, restoreFile, deleteFilePermanent } from '@/api/System/upload';
import { UploadEngine } from '@/utils/Upload/upload';
import { UPLOAD_WORKER_URL } from '@/utils/Upload/spawnWorker';
import type { UploadTask } from '@/utils/Upload/types';
import type { TagColor } from '@douyinfe/semi-ui/lib/es/tag/interface';
import type { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import { useI18n } from '@/utils/i18n';

const { Text } = Typography;

const PAGE_SIZE = 12;

const FILE_TYPE_COLOR: Record<string, TagColor> = {
  image: 'green',
  video: 'blue',
  audio: 'purple',
  file: 'grey',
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

const FileManage: React.FC = () => {
  const { t } = useI18n();

  const [tab, setTab] = useState<'library' | 'recycle'>('library');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video' | 'audio' | 'file'>('all');
  const [keyword, setKeyword] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [rows, setRows] = useState<Api.System.FileInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [previewFile, setPreviewFile] = useState<Api.System.FileInfo | null>(null);

  const typeTabs = [
    { key: 'all' as const, text: t('common.all') },
    { key: 'image' as const, text: t('common.image') },
    { key: 'video' as const, text: t('common.video') },
    { key: 'audio' as const, text: t('common.audio') },
    { key: 'file' as const, text: t('common.file') },
  ];

  // 文件库 / 回收站查询
  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const { data } = await getFileList({
          pageNum,
          pageSize: PAGE_SIZE,
          keyword: keyword.trim() || undefined,
          type: typeFilter,
          deleted: tab === 'recycle' ? 1 : 0,
        });
        setRows(data?.rows ?? []);
        setTotal(data?.total ?? 0);
      } catch {
        // 全局错误提示已由 request 处理
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pageNum, keyword, typeFilter, tab]
  );

  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNum, typeFilter, tab]);

  // 惰性创建上传引擎：onUpdate 同时驱动上传任务列表与列表刷新
  const engineRef = useRef<UploadEngine | null>(null);
  const getEngine = () => {
    if (!engineRef.current) {
      engineRef.current = new UploadEngine({
        concurrency: 3,
        // 切片 worker 走 Blob 代理：静态资源在 CDN 上是跨域的，
        // 直接 new Worker(该地址) 会抛 SecurityError（大文件上传必现）
        workerUrl: UPLOAD_WORKER_URL,
        onUpdate: (snap) => {
          setUploadTasks((prev) => {
            const idx = prev.findIndex((item) => item.id === snap.id);
            if (idx === -1) return [...prev, snap];
            const next = [...prev];
            next[idx] = snap;
            return next;
          });
          if (snap.status === 'success' || snap.status === 'instant') {
            loadDataRef.current(true);
          }
        },
      });
    }
    return engineRef.current;
  };

  const engine = getEngine();

  // 直接上传：文件进队列立即开始，不需要"选择"步骤
  const handleBeforeUpload = (before: BeforeUploadProps) => {
    const fileInstance = before.file.fileInstance;
    if (!fileInstance) return false;
    const [task] = engine.addFiles([fileInstance]);
    setUploadTasks((prev) => [...prev, task]);
    engine.start(task.id);
    return false; // 阻止 Semi 默认上传
  };

  const handleSearch = () => {
    setPageNum(1);
    loadData();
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

  const handleDelete = async (file: Api.System.FileInfo) => {
    const { error } = await deleteFile(file.id);
    if (!error) {
      Toast.success(t('fileManage.deleteSuccess'));
      if (rows.length === 1 && pageNum > 1) {
        setPageNum((prev) => prev - 1);
      } else {
        loadData();
      }
    }
  };

  const handleRestore = async (file: Api.System.FileInfo) => {
    const { error } = await restoreFile(file.id);
    if (!error) {
      Toast.success(t('fileManage.restoreSuccess'));
      if (rows.length === 1 && pageNum > 1) {
        setPageNum((prev) => prev - 1);
      } else {
        loadData();
      }
    }
  };

  const handleDeletePermanent = async (file: Api.System.FileInfo) => {
    const { error } = await deleteFilePermanent(file.id);
    if (!error) {
      Toast.success(t('fileManage.permanentDeleteSuccess'));
      if (rows.length === 1 && pageNum > 1) {
        setPageNum((prev) => prev - 1);
      } else {
        loadData();
      }
    }
  };

  const getTypeKey = (file: Api.System.FileInfo): keyof typeof FILE_TYPE_COLOR => {
    if (file.mimeType?.startsWith('image/')) return 'image';
    if (file.mimeType?.startsWith('video/')) return 'video';
    if (file.mimeType?.startsWith('audio/')) return 'audio';
    return 'file';
  };

  const renderPreview = (file: Api.System.FileInfo) => {
    const isImage = file.mimeType?.startsWith('image/');
    const isVideo = file.mimeType?.startsWith('video/');
    const isAudio = file.mimeType?.startsWith('audio/');
    if (isImage) {
      return <img src={file.url} alt={file.fileName} loading="lazy" className="w-full h-full object-cover block" />;
    }
    if (isVideo) {
      return <video src={file.url} muted preload="metadata" className="w-full h-full object-cover block" />;
    }
    if (isAudio) {
      return <IconMusic size="extra-large" className="text-[var(--semi-color-text-2)]" />;
    }
    return <IconFile size="extra-large" className="text-[var(--semi-color-text-2)]" />;
  };

  const renderCard = (file: Api.System.FileInfo) => {
    const typeKey = getTypeKey(file);
    const inRecycle = tab === 'recycle';
    return (
      <div
        key={file.id}
        className="overflow-hidden rounded-2 border border-solid bg-[var(--semi-color-bg-0)] border-[var(--semi-color-border)] transition-all duration-200 hover:border-[var(--semi-color-primary)] hover:shadow-md"
      >
        <div
          className="relative h-25 flex items-center justify-center bg-[var(--semi-color-fill-0)] cursor-pointer"
          onClick={() => setPreviewFile(file)}
        >
          {renderPreview(file)}
          <span className="absolute right-1.5 bottom-1.5 text-white drop-shadow">
            {typeKey === 'image' ? <IconImage /> : typeKey === 'video' ? <IconVideo /> : null}
          </span>
        </div>
        <div className="p-2 flex flex-col gap-0.5">
          <Text ellipsis={{ showTooltip: true }} className="text-13px max-w-full">
            {file.fileName}
          </Text>
          <div className="flex items-center justify-between">
            <span className="text-12px text-[var(--semi-color-text-2)]">{formatSize(file.fileSize)}</span>
            <Tag size="small" color={FILE_TYPE_COLOR[typeKey]}>
              {typeKey.toUpperCase()}
            </Tag>
          </div>
          <div className="flex items-center gap-1 mt-1">
            <Button
              icon={<IconCopy />}
              theme="borderless"
              size="small"
              title={t('fileManage.copyUrl')}
              onClick={() => copyUrl(file.url)}
            />
            {inRecycle ? (
              <>
                <Popconfirm title={t('fileManage.restoreConfirm')} position="bottom" onConfirm={() => handleRestore(file)}>
                  <Button
                    icon={<IconRestart />}
                    theme="borderless"
                    type="primary"
                    size="small"
                    title={t('fileManage.restore')}
                  />
                </Popconfirm>
                <Popconfirm
                  title={t('fileManage.permanentDeleteConfirm')}
                  position="bottom"
                  onConfirm={() => handleDeletePermanent(file)}
                >
                  <Button
                    icon={<IconDelete />}
                    theme="borderless"
                    type="danger"
                    size="small"
                    title={t('fileManage.permanentDelete')}
                  />
                </Popconfirm>
              </>
            ) : (
              <Popconfirm title={t('fileManage.deleteConfirm')} position="bottom" onConfirm={() => handleDelete(file)}>
                <Button
                  icon={<IconDelete />}
                  theme="borderless"
                  type="danger"
                  size="small"
                  title={t('fileManage.delete')}
                />
              </Popconfirm>
            )}
          </div>
          {inRecycle && file.deletedAt && (
            <span className="text-11px text-[var(--semi-color-text-2)]">{t('fileManage.deletedAt')}: {file.deletedAt}</span>
          )}
        </div>
      </div>
    );
  };

  const renderUploadTask = (task: UploadTask) => (
    <div key={task.id} className="p-2 border border-solid border-[var(--semi-color-border)] rounded-2">
      <div className="flex items-center gap-2 mb-1">
        <Text ellipsis={{ showTooltip: true }} className="flex-1 text-13px">
          {task.file.name}
        </Text>
        {task.status === 'uploading' || task.status === 'hashing' ? (
          <Text type="tertiary" size="small">
            {t('fileManage.uploading')} {task.progress}%
          </Text>
        ) : (
          <Tag
            size="small"
            color={task.status === 'success' || task.status === 'instant' ? 'green' : task.status === 'error' ? 'red' : 'blue'}
          >
            {task.status === 'success' || task.status === 'instant'
              ? t('upload.status.success')
              : task.status === 'error'
                ? t('upload.status.error')
                : t('upload.status.merging')}
          </Tag>
        )}
      </div>
      <Progress percent={task.progress} size="small" showInfo={false} />
    </div>
  );

  const renderPreviewModal = () => {
    if (!previewFile) return null;
    const isImage = previewFile.mimeType?.startsWith('image/');
    const isVideo = previewFile.mimeType?.startsWith('video/');
    const isAudio = previewFile.mimeType?.startsWith('audio/');
    return (
      <Modal
        visible={!!previewFile}
        title={t('fileManage.previewTitle')}
        width={isVideo ? 720 : 520}
        footer={null}
        onCancel={() => setPreviewFile(null)}
      >
        <div className="flex flex-col gap-2 py-2">
          <Text ellipsis={{ showTooltip: true }}>{previewFile.fileName}</Text>
          {isImage ? (
            <img src={previewFile.url} alt={previewFile.fileName} className="w-full max-h-[70vh] object-contain rounded-2" />
          ) : isVideo || isAudio ? (
            <VideoPlayer
              src={previewFile.url}
              width="100%"
              height={isVideo ? 420 : 140}
              className="rounded-2"
              autoPlay={false}
              clickToPlay
              muted={false}
              defaultPlaybackRate={1}
              playbackRateList={[{ label: '1x', value: 1 }]}
              volume={1}
              theme="light"
            />
          ) : (
            <Empty description={t('fileManage.noPreview')} />
          )}
        </div>
      </Modal>
    );
  };

  return (
    <div>
      <Card
        className="flex-[4] mt4"
        title={t('fileManage.title')}
        bodyStyle={{ padding: 10, height: '100%' }}
        headerExtraContent={
          <Button icon={<IconRefresh />} onClick={() => loadData()} title={t('fileManage.refresh')} />
        }
      >
        {/* 直接上传拖拽区（仅上传，不经过选择） */}
        <Upload
          draggable
          multiple
          action=""
          beforeUpload={handleBeforeUpload}
          showUploadList={false}
          className="!mb-4"
        >
          <div className="p-8 text-center flex flex-col items-center gap-1 text-[var(--semi-color-text-2)] cursor-pointer transition-all duration-200 hover:border-[var(--semi-color-primary)]">
            <IconUpload size="extra-large" />
            <Text className="mt-2">{t('fileManage.dropHint')}</Text>
            <Text type="tertiary" size="small">
              {t('fileManage.dropTip')}
            </Text>
          </div>
        </Upload>

        {uploadTasks.length > 0 && (
          <div className="mb-4 flex flex-col gap-2 max-h-48 overflow-auto">
            {uploadTasks.filter((item) => !['success', 'instant', 'error'].includes(item.status)).map(renderUploadTask)}
          </div>
        )}

        {/* 文件库 / 回收站 切换 */}
        <Tabs
          activeKey={tab}
          onChange={(key) => {
            setTab(key as 'library' | 'recycle');
            setPageNum(1);
          }}
          tabList={[
            { tab: t('fileManage.library'), itemKey: 'library' },
            { tab: t('fileManage.recycle'), itemKey: 'recycle' },
          ]}
        />

        {/* 筛选工具栏：类型 tab + 文件名搜索 */}
        <div className="flex items-center justify-between gap-3 my-4">
          <Tabs
            type="button"
            size="small"
            activeKey={typeFilter}
            onChange={(key) => {
              setTypeFilter(key as typeof typeFilter);
              setPageNum(1);
            }}
            tabList={typeTabs.map((item) => ({ tab: item.text, itemKey: item.key }))}
          />
          <Input
            prefix={<IconSearch />}
            placeholder={t('fileManage.searchPlaceholder')}
            value={keyword}
            onChange={(value) => setKeyword(value)}
            onEnterPress={handleSearch}
            showClear
            className="w-55"
          />
        </div>

        <Spin spinning={loading}>
          {rows.length === 0 && !loading ? (
            <Empty
              description={tab === 'recycle' ? t('fileManage.recycleEmpty') : t('fileManage.empty')}
              className="py-12"
            />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {rows.map(renderCard)}
            </div>
          )}
        </Spin>

        <div className="flex justify-end mt-4">
          <Pagination
            size="small"
            total={total}
            pageSize={PAGE_SIZE}
            currentPage={pageNum}
            onChange={(page) => setPageNum(page)}
            showSizeChanger={false}
          />
        </div>
      </Card>

      {renderPreviewModal()}
    </div>
  );
};

export default FileManage;
