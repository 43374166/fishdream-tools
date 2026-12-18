import CryptoJS from 'crypto-js';

// 导出为 CryptoHelper 以兼容现有代码
export const CryptoHelper = {
  encrypt,
  decrypt,
  encryptBase64,
  decryptBase64,
  generateAesKey,
  generateRandomIV,
  encryptWithAes,
  decryptWithAes,
  base64Encode,
  base64Decode
};

/**
 * AES加密
 */
function encrypt(text: string, key: string): string {
  return CryptoJS.AES.encrypt(text, key).toString();
}

/**
 * AES解密
 */
function decrypt(encryptedText: string, key: string): string {
  const bytes = CryptoJS.AES.decrypt(encryptedText, key);
  return bytes.toString(CryptoJS.enc.Utf8);
}

/**
 * Base64加密
 */
function encryptBase64(text: string): string {
  return CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(text));
}

/**
 * Base64解密
 */
function decryptBase64(base64Text: string): string {
  return CryptoJS.enc.Base64.parse(base64Text).toString(CryptoJS.enc.Utf8);
}

/**
 * 生成AES密钥
 */
function generateAesKey(): string {
  return CryptoJS.lib.WordArray.random(128/8).toString();
}

/**
 * 生成随机IV
 */
function generateRandomIV(): string {
  return CryptoJS.lib.WordArray.random(128/8).toString();
}

/**
 * 使用AES加密
 */
function encryptWithAes(text: string, key: string): string {
  return CryptoJS.AES.encrypt(text, key).toString();
}

/**
 * 使用AES解密
 */
function decryptWithAes(encryptedText: string, key: string): string {
  const bytes = CryptoJS.AES.decrypt(encryptedText, key);
  return bytes.toString(CryptoJS.enc.Utf8);
}

/**
 * Base64编码
 */
function base64Encode(text: string): string {
  return CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(text));
}

/**
 * Base64解码
 */
function base64Decode(base64Text: string): string {
  return CryptoJS.enc.Base64.parse(base64Text).toString(CryptoJS.enc.Utf8);
}