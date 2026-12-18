import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Empty,
  Input,
  Modal,
  Spin,
  Tag,
  Toast,
} from '@douyinfe/semi-ui';
import {
  IconDelete,
  IconImage,
  IconSearch,
  IconUpload,
} from '@douyinfe/semi-icons';

interface ImageLibraryModalProps {
  visible: boolean;
  images: Api.ImageLibrary.ImageItem[];
  loading: boolean;
  uploading: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onUpload: (files: File[]) => Promise<Api.ImageLibrary.ImageItem[]>;
  onDelete: (image: Api.ImageLibrary.ImageItem) => Promise<void>;
  onInsert: (image: Api.ImageLibrary.ImageItem, alt: string) => void;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function formatSize(bytes: number) {
  if (!bytes) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function errorText(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

const ImageLibraryModal: React.FC<ImageLibraryModalProps> = ({
  visible,
  images,
  loading,
  uploading,
  onClose,
  onRefresh,
  onUpload,
  onDelete,
  onInsert,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [alt, setAlt] = useState('');
  const [deletingId, setDeletingId] = useState('');

  const filtered = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    if (!query) return images;
    return images.filter((image) =>
      image.fileName.toLowerCase().includes(query)
    );
  }, [images, keyword]);

  const selected = images.find((image) => image.imageId === selectedId) || null;

  useEffect(() => {
    if (!visible) return;
    setKeyword('');
    setAlt('');
    setSelectedId((current) => {
      if (current && images.some((image) => image.imageId === current)) {
        return current;
      }
      return images[0]?.imageId || '';
    });
  }, [visible, images]);

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    const invalid = files.find(
      (file) => !file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES
    );
    if (invalid) {
      Toast.warning(
        invalid.size > MAX_IMAGE_BYTES
          ? '单张图片不能超过 8MB'
          : '请选择 JPG、PNG、WebP、GIF 或 BMP 图片'
      );
      return;
    }
    try {
      const uploaded = await onUpload(files);
      if (uploaded.length) {
        setSelectedId(uploaded[uploaded.length - 1].imageId);
      }
    } catch (error) {
      Toast.error(errorText(error, '图片上传失败，请稍后重试'));
    }
  };

  const handleDelete = async (
    event: React.MouseEvent,
    image: Api.ImageLibrary.ImageItem
  ) => {
    event.stopPropagation();
    if (deletingId) return;
    setDeletingId(image.imageId);
    try {
      await onDelete(image);
      if (selectedId === image.imageId) {
        const remaining = images.filter(
          (item) => item.imageId !== image.imageId
        );
        setSelectedId(remaining[0]?.imageId || '');
      }
    } catch (error) {
      Toast.error(errorText(error, '删除图片失败'));
    } finally {
      setDeletingId('');
    }
  };

  const handleInsert = () => {
    if (!selected) {
      Toast.warning('请先选择一张图片');
      return;
    }
    onInsert(selected, alt.trim());
  };

  return (
    <Modal
      title="插入图片"
      visible={visible}
      width={780}
      onCancel={onClose}
      className="md-image-library-modal"
      footer={
        <div className="md-image-library-footer">
          <Button theme="borderless" onClick={onClose}>
            取消
          </Button>
          <Button
            theme="solid"
            type="primary"
            icon={<IconImage />}
            disabled={!selected}
            onClick={handleInsert}
          >
            插入到 Markdown
          </Button>
        </div>
      }
    >
      <div className="md-image-library">
        <div className="md-image-library__toolbar">
          <div>
            <strong>我的图片库</strong>
            <span>
              已上传 {images.length} 张，支持直接粘贴或拖拽图片自动上传
            </span>
          </div>
          <div className="md-image-library__toolbar-actions">
            <Input
              prefix={<IconSearch />}
              value={keyword}
              onChange={setKeyword}
              placeholder="搜索文件名"
              showClear
              style={{ width: 190 }}
            />
            <Button
              theme="light"
              type="primary"
              icon={<IconUpload />}
              loading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? '上传中…' : '上传新图片'}
            </Button>
          </div>
        </div>

        <input
          ref={inputRef}
          hidden
          multiple
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
          onChange={handleFileChange}
        />

        {loading && images.length === 0 ? (
          <div className="md-image-library__empty">
            <Spin tip="正在加载图片库…" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="md-image-library__empty">
            <Empty
              title={images.length ? '没有匹配的图片' : '图片库还是空的'}
              description={
                images.length
                  ? '换个关键词试试'
                  : '上传图片，或直接在 Markdown 编辑区粘贴图片'
              }
            />
          </div>
        ) : (
          <div className="md-image-library__grid">
            {filtered.map((image) => (
              <article
                key={image.imageId}
                className={`md-image-library-card ${
                  selectedId === image.imageId ? 'is-selected' : ''
                }`}
                role="button"
                tabIndex={0}
                aria-pressed={selectedId === image.imageId}
                onClick={() => setSelectedId(image.imageId)}
                onDoubleClick={() => {
                  setSelectedId(image.imageId);
                  onInsert(image, alt.trim());
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedId(image.imageId);
                  }
                }}
              >
                <div className="md-image-library-card__thumb">
                  <img src={image.url} alt={image.fileName} loading="lazy" />
                  <button
                    type="button"
                    className="md-image-library-card__delete"
                    aria-label={`删除 ${image.fileName}`}
                    disabled={deletingId === image.imageId}
                    onClick={(event) => void handleDelete(event, image)}
                  >
                    <IconDelete />
                  </button>
                  {selectedId === image.imageId && (
                    <span className="md-image-library-card__check">✓</span>
                  )}
                </div>
                <div className="md-image-library-card__info">
                  <strong title={image.fileName}>{image.fileName}</strong>
                  <div>
                    <Tag size="small" color="green">
                      已上传
                    </Tag>
                    {image.width > 0 && image.height > 0 && (
                      <small>
                        {image.width}×{image.height}
                      </small>
                    )}
                    <small>{formatSize(image.fileSize)}</small>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="md-image-library__options">
          <label htmlFor="md-image-library-alt">
            图片说明（可选，作为 Markdown 图片标题）
          </label>
          <Input
            id="md-image-library-alt"
            value={alt}
            onChange={setAlt}
            maxLength={160}
            placeholder="例如：项目流程图、现场参考图"
            showClear
          />
          <div className="md-image-library__hint">
            <span>
              {selected
                ? `已选择：${selected.fileName}`
                : '请选择一张图片'}
            </span>
            <button type="button" onClick={onRefresh} disabled={loading}>
              刷新图片库
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default ImageLibraryModal;
