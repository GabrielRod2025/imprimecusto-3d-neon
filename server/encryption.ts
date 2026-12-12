import crypto from 'node:crypto';

function getDerivedKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) throw new Error('Configure ENCRYPTION_SECRET com pelo menos 32 caracteres.');
  // Derive a deterministic 32-byte key using sha256
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts sensitive string (e.g. access_token, refresh_token, client_secret)
 * using AES-256-GCM with unique IV per encryption.
 * Output format: "iv_hex:authTag_hex:cipher_hex"
 */
export function encryptToken(plainText: string): string {
  if (!plainText) return '';
  const key = getDerivedKey();
  const iv = crypto.randomBytes(12); // standard 96-bit IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export interface DecryptTokenResult {
  value: string | null;
  failed: boolean;
  reason?: string;
}

/**
 * Safely decrypts an encrypted token string without throwing or spamming logs on key mismatch.
 */
export function decryptTokenSafe(encryptedString: string): DecryptTokenResult {
  if (!encryptedString) return { value: null, failed: false };
  try {
    const parts = encryptedString.split(':');
    if (parts.length !== 3) {
      return { value: null, failed: true, reason: 'invalid_format' };
    }
    const [ivHex, authTagHex, cipherHex] = parts;
    const key = getDerivedKey();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const cipherText = Buffer.from(cipherHex, 'hex');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()]);
    return { value: decrypted.toString('utf8'), failed: false };
  } catch {
    return { value: null, failed: true, reason: 'key_mismatch_or_corrupted' };
  }
}

/**
 * Decrypts an encrypted token string. Returns null if decryption fails.
 */
export function decryptToken(encryptedString: string): string | null {
  return decryptTokenSafe(encryptedString).value;
}
