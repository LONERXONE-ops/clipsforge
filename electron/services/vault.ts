import { safeStorage } from 'electron';

export class SecretVault {
  encrypt(plainText: string): string {
    if (!plainText) return '';
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return `dpapi:${safeStorage.encryptString(plainText).toString('base64')}`;
      }
    } catch {
      /* fallback */
    }
    return `b64:${Buffer.from(plainText, 'utf8').toString('base64')}`;
  }

  decrypt(encoded: string | null | undefined): string | null {
    if (!encoded) return null;
    try {
      if (encoded.startsWith('dpapi:')) {
        const buf = Buffer.from(encoded.slice(6), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (encoded.startsWith('b64:')) {
        return Buffer.from(encoded.slice(4), 'base64').toString('utf8');
      }
      return encoded;
    } catch {
      return null;
    }
  }
}
