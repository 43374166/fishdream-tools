declare namespace Api {
  namespace ImageLibrary {
    interface ImageItem {
      imageId: string;
      fileName: string;
      url: string;
      mimeType: string;
      fileSize: number;
      width: number;
      height: number;
      createdAt: string;
    }

    interface ImageListResponse {
      images: ImageItem[];
    }
  }
}
