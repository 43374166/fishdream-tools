import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:encrypt/encrypt.dart' as enc;

String encryptAesText(String plainText, String secret, {Random? random}) {
  if (plainText.isEmpty) throw Exception('请输入要加密的文本');
  if (secret.isEmpty) throw Exception('请输入加密密钥');
  final rng = random ?? Random.secure();
  final keyBytes = sha256.convert(utf8.encode(secret)).bytes;
  final ivBytes = Uint8List.fromList(
    List<int>.generate(16, (_) => rng.nextInt(256)),
  );
  final encrypter = _aesEncrypter(keyBytes);
  final encrypted = encrypter.encrypt(plainText, iv: enc.IV(ivBytes));
  return 'FD-AES1:${base64Encode(ivBytes)}:${base64Encode(encrypted.bytes)}';
}

String decryptAesText(String cipherText, String secret) {
  if (secret.isEmpty) throw Exception('请输入解密密钥');
  final parts = cipherText.trim().split(':');
  if (parts.length != 3 || parts.first != 'FD-AES1') {
    throw Exception('密文格式不正确，应为 FD-AES1:IV:密文');
  }
  final ivBytes = base64Decode(parts[1]);
  final encryptedBytes = base64Decode(parts[2]);
  if (ivBytes.length != 16) throw Exception('密文 IV 长度不正确');
  final keyBytes = sha256.convert(utf8.encode(secret)).bytes;
  final decrypted = _aesEncrypter(
    keyBytes,
  ).decryptBytes(enc.Encrypted(encryptedBytes), iv: enc.IV(ivBytes));
  return utf8.decode(decrypted);
}

String generateAesKey({Random? random}) {
  final rng = random ?? Random.secure();
  final bytes = List<int>.generate(32, (_) => rng.nextInt(256));
  return base64UrlEncode(bytes).replaceAll('=', '');
}

enc.Encrypter _aesEncrypter(List<int> keyBytes) {
  return enc.Encrypter(
    enc.AES(
      enc.Key(Uint8List.fromList(keyBytes)),
      mode: enc.AESMode.cbc,
      padding: 'PKCS7',
    ),
  );
}
