import React, { useState, useRef } from 'react';
import { Modal, Button, Avatar, Notification, Upload } from '@douyinfe/semi-ui';
import { IconCamera } from '@douyinfe/semi-icons';
import ReactCrop, { Crop, PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import { fetchUploadAvatar } from '@/api/System';

interface AvatarUploadProps {
  currentAvatar?: string;
  username?: string;
  onUploadSuccess: (fileUrl: string) => void;
  size?: 'small' | 'medium' | 'large';
}

const AvatarUpload: React.FC<AvatarUploadProps> = ({
  currentAvatar,
  username,
  onUploadSuccess,
  size = 'large'
}) => {
  const [visible, setVisible] = useState(false);
  const [imageSrc, setImageSrc] = useState<string>('');
  const [crop, setCrop] = useState<Crop>({
    unit: '%',
    width: 90,
    height: 90,
    x: 5,
    y: 5,
  });
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isLoading, setIsLoading] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // 获取头像尺寸
  const getAvatarSize = () => {
    switch (size) {
      case 'small': return { width: 40, height: 40 };
      case 'medium': return { width: 60, height: 60 };
      case 'large': return { width: 80, height: 80 };
      default: return { width: 80, height: 80 };
    }
  };

  // 处理文件选择
  const handleFileSelect = (file: BeforeUploadProps) => {
    console.log(file);

    const fileInstance = file.file.fileInstance;

    // fileInstance 可能不存在（非本地文件来源），此时无法读取文件
    if (!fileInstance) {
      Notification.error({ content: '未获取到文件信息' });
      return false;
    }

    // 检查文件大小（最大5MB）
    if (fileInstance.size > 5 * 1024 * 1024) {
      Notification.error({ content: '文件大小不能超过5MB' });
      return false;
    }

    // 检查文件类型
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];

    if (!allowedTypes.includes(fileInstance.type)) {
      Notification.error({ content: '只支持 JPG、PNG、GIF 格式的图片' });
      return false;
    }

    // 读取文件并显示裁剪界面
    const reader = new FileReader();
    reader.onload = (e) => {
      setImageSrc(e.target?.result as string);
      setVisible(true);
    };
    reader.readAsDataURL(fileInstance);

    return false; // 阻止默认上传
  };

  // 图片加载完成
  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    // 设置默认裁剪区域为正方形
    const minDimension = Math.min(width, height);
    const cropSize = Math.min(minDimension, 300); // 最大300px

    setCrop({
      unit: 'px',
      width: cropSize,
      height: cropSize,
      x: (width - cropSize) / 2,
      y: (height - cropSize) / 2,
    });
  };

  // 生成裁剪后的图片
  const generateCroppedImage = (): Promise<Blob> => {
    return new Promise((resolve) => {
      const canvas = previewCanvasRef.current;
      const image = imgRef.current;

      if (!canvas || !image || !completedCrop) {
        throw new Error('裁剪数据不完整');
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('无法获取画布上下文');
      }

      const scaleX = image.naturalWidth / image.width;
      const scaleY = image.naturalHeight / image.height;

      const pixelRatio = window.devicePixelRatio;
      canvas.width = completedCrop.width * pixelRatio;
      canvas.height = completedCrop.height * pixelRatio;

      ctx.scale(pixelRatio, pixelRatio);
      ctx.imageSmoothingQuality = 'high';

      const cropX = completedCrop.x * scaleX;
      const cropY = completedCrop.y * scaleY;
      const cropWidth = completedCrop.width * scaleX;
      const cropHeight = completedCrop.height * scaleY;

      ctx.drawImage(
        image,
        cropX,
        cropY,
        cropWidth,
        cropHeight,
        0,
        0,
        completedCrop.width,
        completedCrop.height
      );

      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        }
      }, 'image/jpeg', 0.9);
    });
  };

  // 确认上传
  const handleConfirmUpload = async () => {
    if (!completedCrop) {
      Notification.error({ content: '请先选择裁剪区域' });
      return;
    }

    setIsLoading(true);
    try {
      const croppedImageBlob = await generateCroppedImage();

      // 创建文件对象
      const file = new File([croppedImageBlob], 'avatar.jpg', {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });

      const { error, data } = await fetchUploadAvatar(file);

      if(error) {
        return Notification.error({ content: error.message });
      }

      Notification.success({ content: '头像上传成功' });
      onUploadSuccess(data.avatarUrl);
      setVisible(false);
    } catch (error) {
      console.error('上传失败:', error);
      Notification.error({ content: '上传失败，请重试' });
    } finally {
      setIsLoading(false);
    }
  };

  const avatarSize = getAvatarSize();

  return (
    <>
      <Upload
        accept="image/*"
        beforeUpload={handleFileSelect}
        showUploadList={false}
      >
        <div style={{ position: 'relative', display: 'inline-block', cursor: 'pointer' }}>
          <Avatar
            size={size}
            src={currentAvatar}
            style={{
              width: avatarSize.width,
              height: avatarSize.height,
              border: '2px solid #f0f0f0',
            }}
          >
            {!currentAvatar && (username?.charAt(0) || 'U')}
          </Avatar>
          <div style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            background: 'rgba(0,0,0,0.6)',
            borderRadius: '50%',
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid white',
          }}>
            <IconCamera style={{ color: 'white', fontSize: '12px' }} />
          </div>
        </div>
      </Upload>

      <Modal
        title="裁剪头像"
        visible={visible}
        onCancel={() => setVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setVisible(false)}>
            取消
          </Button>,
          <Button
            key="confirm"
            type="primary"
            loading={isLoading}
            onClick={handleConfirmUpload}
          >
            确认上传
          </Button>,
        ]}
        width={600}
      >
        <div style={{ textAlign: 'center' }}>
          {imageSrc && (
            <>
              <ReactCrop
                crop={crop}
                onChange={(_, percentCrop) => setCrop(percentCrop)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={1} // 强制1:1比例
                minWidth={100}
                minHeight={100}
                maxWidth={500}
                maxHeight={500}
              >
                <img
                  ref={imgRef}
                  src={imageSrc}
                  style={{ maxWidth: '100%', maxHeight: '400px' }}
                  onLoad={onImageLoad}
                  alt="裁剪预览"
                />
              </ReactCrop>

              <div style={{ marginTop: '16px' }}>
                <p style={{ color: '#666', fontSize: '14px' }}>
                  拖动选框调整裁剪区域，确保头像在中心位置
                </p>
              </div>

              {/* 隐藏的画布用于生成裁剪后的图片 */}
              <canvas
                ref={previewCanvasRef}
                style={{ display: 'none' }}
              />
            </>
          )}
        </div>
      </Modal>
    </>
  );
};

export default AvatarUpload;
