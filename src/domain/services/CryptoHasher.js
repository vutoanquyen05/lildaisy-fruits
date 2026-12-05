/**
 * CryptoHasher — Tiện ích băm mật khẩu (PBKDF2 SHA-256) và sinh mã OTP ngẫu nhiên.
 * Tách riêng khỏi AuthService để tuân thủ nguyên lý Single Responsibility (SRP).
 */
export class CryptoHasher {
  constructor(iterations = 210000) {
    this.iterations = iterations;
  }

  /**
   * Sinh mảng muối (salt) ngẫu nhiên dạng mảng số để tuần tự hóa JSON dễ dàng.
   * @returns {number[]}
   */
  generateSalt() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)));
  }

  /**
   * Băm mật khẩu với PBKDF2-SHA256.
   * @param {string} password
   * @param {number[] | Uint8Array} salt
   * @returns {Promise<string>}
   */
  async deriveVerifier(password, salt) {
    const saltBytes = salt instanceof Uint8Array ? salt : new Uint8Array(salt);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: saltBytes,
        iterations: this.iterations,
      },
      keyMaterial,
      256
    );
    return Array.from(new Uint8Array(derivedBits)).join(',');
  }

  /**
   * Sinh mã OTP 6 chữ số an toàn mật mã.
   * @returns {string}
   */
  generateSixDigitOtp() {
    const randomValue = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
    return String(randomValue).padStart(6, '0');
  }
}
