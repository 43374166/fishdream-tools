import 'dart:typed_data';

const int maxPhotoUploadBytes = 8 << 20;

class PreparedPhotoUpload {
  const PreparedPhotoUpload({
    required this.bytes,
    required this.fileName,
    required this.mimeType,
  });

  final Uint8List bytes;
  final String fileName;
  final String mimeType;
}

/// The backend validates images from their magic bytes and requires the file
/// extension to match. Normalizing here also converts picker names such as
/// HEIC/IMG_0001 into a safe JPG name when the platform returned JPEG bytes.
PreparedPhotoUpload preparePhotoUpload(Uint8List bytes, {DateTime? now}) {
  if (bytes.isEmpty) {
    throw const FormatException('请选择要上传的例图');
  }
  if (bytes.length > maxPhotoUploadBytes) {
    throw const FormatException('图片超过 8MB，请选择更小的图片');
  }
  final format = _detectPhotoFormat(bytes);
  if (format == null) {
    throw const FormatException('仅支持 JPG、PNG 或 WebP 图片');
  }
  final stamp = (now ?? DateTime.now()).millisecondsSinceEpoch;
  return PreparedPhotoUpload(
    bytes: bytes,
    fileName: 'photo_ref_$stamp.${format.$1}',
    mimeType: format.$2,
  );
}

(String, String)? _detectPhotoFormat(Uint8List bytes) {
  if (bytes.length >= 3 &&
      bytes[0] == 0xFF &&
      bytes[1] == 0xD8 &&
      bytes[2] == 0xFF) {
    return ('jpg', 'image/jpeg');
  }
  const pngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  if (bytes.length >= pngSignature.length) {
    var matches = true;
    for (var i = 0; i < pngSignature.length; i++) {
      if (bytes[i] != pngSignature[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return ('png', 'image/png');
  }
  if (bytes.length >= 12 &&
      String.fromCharCodes(bytes.sublist(0, 4)) == 'RIFF' &&
      String.fromCharCodes(bytes.sublist(8, 12)) == 'WEBP') {
    return ('webp', 'image/webp');
  }
  return null;
}
