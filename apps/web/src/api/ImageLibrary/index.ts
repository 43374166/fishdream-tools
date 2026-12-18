import { request } from '@/utils/request';

export const fetchImageLibrary = () =>
  request<Api.ImageLibrary.ImageListResponse>({
    url: '/api/image-library/images',
    method: 'get',
  });

export const uploadImageLibraryFile = (file: File) => {
  const form = new FormData();
  form.append('file', file, file.name);
  return request<Api.ImageLibrary.ImageItem>({
    url: '/api/image-library/images/upload',
    method: 'post',
    data: form,
    timeout: 2 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });
};

export const deleteImageLibraryFile = (imageId: string) =>
  request<boolean>({
    url: `/api/image-library/images/${encodeURIComponent(imageId)}`,
    method: 'delete',
  });
