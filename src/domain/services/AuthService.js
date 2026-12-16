const PHONE_PATTERN = /^0\d{9}$/;
const OTP_TTL_MS = 5 * 60 * 1000;

/**
 * AuthService — Quản lý đăng ký, đăng nhập, phiên người dùng và khôi phục mật khẩu OTP.
 * Đồng bộ trực tiếp với PostgreSQL qua ApiClient (tự dự phòng cục bộ nếu mất kết nối máy chủ).
 */
export class AuthService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AccountRepository.js').AccountRepository} deps.accountRepository
   * @param {import('./CryptoHasher.js').CryptoHasher} deps.cryptoHasher
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   * @param {(ctx: { addresses?: any[], orders?: any[] }) => void} [deps.onContextHydrated]
   */
  constructor({ accountRepository, cryptoHasher, eventBus, apiClient = null, onContextHydrated }) {
    this.accountRepository = accountRepository;
    this.cryptoHasher = cryptoHasher;
    this.eventBus = eventBus;
    this.apiClient = apiClient;
    this.onContextHydrated = onContextHydrated || null;

    /** @type {{ phone: string, name: string, gender: string, role?: string } | null} */
    this.activeUser = null;

    // Challenge IDs khi kết nối PostgreSQL API
    this.signupChallengeId = '';
    this.recoverChallengeId = '';
    this.phoneChangeChallengeId = '';
    this.accountPasswordChallengeId = '';

    // Dự phòng in-memory khi chạy file tĩnh không có Backend
    this.otpChallenge = null;
    this.phoneChangeOtpChallenge = null;
    this.accountPasswordOtpChallenge = null;
    this.signupOtpChallenge = null;
  }

  get isAuthenticated() {
    return this.activeUser !== null;
  }

  get isAdmin() {
    return this.activeUser?.role === 'admin';
  }

  get currentUser() {
    return this.activeUser ? { ...this.activeUser } : null;
  }

  isValidPhone(phone) {
    return PHONE_PATTERN.test(String(phone || '').trim());
  }

  /**
   * Khôi phục phiên đăng nhập hiện có từ PostgreSQL khi tải trang.
   */
  async restoreSession() {
    if (!this.apiClient) return null;
    try {
      const { ok, data } = await this.apiClient.request('/api/auth/me');
      if (ok && data.user) {
        this.#hydrateContext(data);
        this.#setActiveUser(data.user);
        return this.currentUser;
      }
      this.apiClient.setSessionToken('');
      return null;
    } catch {
      return null;
    }
  }

  async requestSignupOtp(payload) {
    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/signup/request-otp', {
          method: 'POST',
          body: payload,
        });
        if (!ok) {
          return { ok: false, field: data.field || 'phone', message: data.message };
        }
        this.signupChallengeId = data.challengeId;
        return {
          ok: true,
          phone: data.phone,
          code: data.code,
          hint: data.hint,
        };
      } catch {
        // Rơi xuống chế độ dự phòng cục bộ nếu máy chủ chưa bật
      }
    }

    const prepared = await this.#prepareLocalAccount(payload);
    if (!prepared.ok) return prepared;
    const code = this.cryptoHasher.generateSixDigitOtp();
    this.signupOtpChallenge = {
      ...prepared.account,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
    };
    return {
      ok: true,
      phone: prepared.account.phone,
      code,
      hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`,
    };
  }

  async resendSignupOtp() {
    if (this.apiClient && this.signupChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/signup/resend-otp', {
          method: 'POST',
          body: { challengeId: this.signupChallengeId },
        });
        if (!ok) {
          return { ok: false, expired: Boolean(data.expired), message: data.message };
        }
        this.signupChallengeId = data.challengeId;
        return { ok: true, phone: data.phone, code: data.code, hint: data.hint };
      } catch {
        // fallback
      }
    }

    if (!this.signupOtpChallenge) {
      return {
        ok: false,
        expired: true,
        message: 'Phiên xác thực đăng ký đã hết hạn. Vui lòng nhập lại thông tin.',
      };
    }
    const code = this.cryptoHasher.generateSixDigitOtp();
    this.signupOtpChallenge.code = code;
    this.signupOtpChallenge.expiresAt = Date.now() + OTP_TTL_MS;
    return {
      ok: true,
      phone: this.signupOtpChallenge.phone,
      code,
      hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`,
    };
  }

  async confirmSignupOtp(code) {
    if (this.apiClient && this.signupChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/signup/confirm-otp', {
          method: 'POST',
          body: { challengeId: this.signupChallengeId, code },
        });
        if (!ok) {
          if (data.expired) this.clearSignupOtp();
          return { ok: false, expired: Boolean(data.expired), message: data.message };
        }
        if (data.sessionToken) {
          this.apiClient.setSessionToken(data.sessionToken);
        }
        this.#hydrateContext(data);
        this.#setActiveUser(data.user);
        this.clearSignupOtp();
        return { ok: true, user: this.currentUser, message: data.message };
      } catch {
        // fallback
      }
    }

    if (!this.signupOtpChallenge) {
      return {
        ok: false,
        expired: true,
        message: 'Phiên xác thực đăng ký đã hết hạn. Vui lòng đăng ký lại.',
      };
    }
    if (Date.now() >= this.signupOtpChallenge.expiresAt) {
      this.clearSignupOtp();
      return {
        ok: false,
        expired: true,
        message: 'Mã OTP đã hết hạn. Vui lòng đăng ký lại để nhận mã mới.',
      };
    }
    if (String(code || '').trim() !== this.signupOtpChallenge.code) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }
    const account = {
      phone: this.signupOtpChallenge.phone,
      name: this.signupOtpChallenge.name,
      gender: this.signupOtpChallenge.gender,
      salt: this.signupOtpChallenge.salt,
      verifier: this.signupOtpChallenge.verifier,
    };
    this.accountRepository.upsert(account);
    this.#setActiveUser(account);
    this.clearSignupOtp();
    return {
      ok: true,
      user: this.currentUser,
      message: 'Đăng ký tài khoản thành công. Số điện thoại của bạn đã được xác nhận.',
    };
  }

  async login({ phone, password }) {
    if (!this.isValidPhone(phone)) {
      return { ok: false, field: 'phone', message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/login', {
          method: 'POST',
          body: { phone, password },
        });
        if (!ok) {
          return { ok: false, field: data.field || 'phone', message: data.message };
        }
        if (data.sessionToken) {
          this.apiClient.setSessionToken(data.sessionToken);
        }
        this.#hydrateContext(data);
        this.#setActiveUser(data.user);
        return { ok: true, user: this.currentUser };
      } catch {
        // fallback
      }
    }

    const existing = this.accountRepository.findByPhone(phone);
    if (!existing) {
      return { ok: false, field: 'phone', message: 'Số điện thoại hoặc mật khẩu chưa đúng.' };
    }
    const computedVerifier = await this.cryptoHasher.deriveVerifier(password, existing.salt);
    if (computedVerifier !== existing.verifier) {
      return { ok: false, field: 'password', message: 'Số điện thoại hoặc mật khẩu chưa đúng.' };
    }
    this.#setActiveUser(existing);
    return { ok: true, user: this.currentUser };
  }

  async logout() {
    if (this.apiClient) {
      try {
        await this.apiClient.request('/api/auth/logout', { method: 'POST' });
      } catch {
        // Bỏ qua lỗi mạng khi đăng xuất
      }
      this.apiClient.setSessionToken('');
    }
    this.activeUser = null;
    this.#hydrateContext({ addresses: [], orders: [] });
    this.eventBus.emit('auth:changed', { user: null });
  }

  async requestPasswordOtp(phone) {
    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/recover/request-otp', {
          method: 'POST',
          body: { phone },
        });
        if (!ok) return { ok: false, message: data.message };
        this.recoverChallengeId = data.challengeId;
        return { ok: true, code: data.code, hint: data.hint };
      } catch {
        // fallback
      }
    }

    if (!this.isValidPhone(phone) || !this.accountRepository.hasPhone(phone)) {
      return { ok: false, message: 'Vui lòng nhập số điện thoại đã đăng ký.' };
    }
    const code = this.cryptoHasher.generateSixDigitOtp();
    this.otpChallenge = { phone, code, expiresAt: Date.now() + OTP_TTL_MS, verified: false };
    return { ok: true, code, hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).` };
  }

  async verifyPasswordOtp({ phone, code }) {
    if (this.apiClient && this.recoverChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/recover/verify-otp', {
          method: 'POST',
          body: { challengeId: this.recoverChallengeId, phone, code },
        });
        if (!ok) {
          if (data.expired) this.clearOtpChallenge();
          return { ok: false, expired: Boolean(data.expired), message: data.message };
        }
        return { ok: true };
      } catch {
        // fallback
      }
    }

    if (!this.otpChallenge) {
      return { ok: false, expired: true, message: 'Vui lòng lấy mã OTP trước khi xác nhận.' };
    }
    if (Date.now() >= this.otpChallenge.expiresAt) {
      this.clearOtpChallenge();
      return { ok: false, expired: true, message: 'Mã đã hết hạn. Vui lòng lấy mã mới.' };
    }
    if (this.otpChallenge.phone !== phone || String(code).trim() !== this.otpChallenge.code) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }
    this.otpChallenge.verified = true;
    return { ok: true };
  }

  async resetPasswordAfterOtp({ phone, newPassword, confirmPassword }) {
    if (this.apiClient && this.recoverChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/recover/reset-password', {
          method: 'POST',
          body: {
            challengeId: this.recoverChallengeId,
            phone,
            newPassword,
            confirmPassword,
          },
        });
        if (!ok) {
          if (data.expired) this.clearOtpChallenge();
          return {
            ok: false,
            expired: Boolean(data.expired),
            field: data.field,
            message: data.message,
          };
        }
        this.clearOtpChallenge();
        return { ok: true, phone: data.phone, message: data.message };
      } catch {
        // fallback
      }
    }

    if (!this.otpChallenge || !this.otpChallenge.verified || this.otpChallenge.phone !== phone) {
      return { ok: false, expired: true, message: 'Phiên xác thực OTP không hợp lệ.' };
    }
    if (!newPassword) {
      return { ok: false, expired: false, field: 'newPassword', message: 'Vui lòng nhập mật khẩu mới.' };
    }
    if (newPassword !== confirmPassword) {
      return {
        ok: false,
        expired: false,
        field: 'confirmPassword',
        message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.',
      };
    }
    const existing = this.accountRepository.findByPhone(phone);
    if (!existing) {
      return { ok: false, expired: true, message: 'Không tìm thấy tài khoản tương ứng.' };
    }
    const salt = this.cryptoHasher.generateSalt();
    const verifier = await this.cryptoHasher.deriveVerifier(newPassword, salt);
    this.accountRepository.upsert({ ...existing, salt, verifier });
    this.clearOtpChallenge();
    return {
      ok: true,
      phone,
      message: 'Mật khẩu của bạn đã được cập nhật thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    };
  }

  async updateProfile({ name, gender, phone }) {
    if (!this.activeUser) {
      return { ok: false, field: 'name', message: 'Bạn cần đăng nhập để cập nhật thông tin.' };
    }

    const previousPhone = this.activeUser.phone;
    const cleanName = String(name || '').trim();
    const cleanGender = gender === 'Nữ' ? 'Nữ' : 'Nam';
    const cleanPhone = String(phone || previousPhone).trim();

    if (!this.isValidPhone(cleanPhone)) {
      return { ok: false, field: 'phone', message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/profile', {
          method: 'PATCH',
          body: { name: cleanName, gender: cleanGender },
        });
        if (!ok) return { ok: false, field: 'name', message: data.message };
        this.#setActiveUser(data.user);
        this.eventBus.emit('auth:profile-updated', { previousPhone, user: this.currentUser });
        return { ok: true, user: this.currentUser, message: data.message };
      } catch {
        // fallback
      }
    }

    const existing = this.accountRepository.findByPhone(previousPhone);
    const updatedAccount = {
      ...(existing || {}),
      name: cleanName,
      gender: cleanGender,
      phone: cleanPhone,
    };
    if (cleanPhone !== previousPhone) {
      this.accountRepository.deleteById(previousPhone);
    }
    this.accountRepository.upsert(updatedAccount);
    this.#setActiveUser(updatedAccount);
    this.eventBus.emit('auth:profile-updated', { previousPhone, user: this.currentUser });
    return { ok: true, user: this.currentUser, message: 'Đã cập nhật thông tin cá nhân.' };
  }

  async requestPhoneChangeOtp(newPhone) {
    if (!this.activeUser) {
      return { ok: false, message: 'Bạn cần đăng nhập để thực hiện thao tác này.' };
    }
    const cleanPhone = String(newPhone || '').trim();
    if (!this.isValidPhone(cleanPhone)) {
      return { ok: false, message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
    }
    if (cleanPhone === this.activeUser.phone) {
      return { ok: false, message: 'Vui lòng nhập số điện thoại mới khác với số hiện tại.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/phone-change/request-otp', {
          method: 'POST',
          body: { newPhone: cleanPhone },
        });
        if (!ok) return { ok: false, message: data.message };
        this.phoneChangeChallengeId = data.challengeId;
        return { ok: true, code: data.code, hint: data.hint };
      } catch {
        // fallback
      }
    }

    if (this.accountRepository.hasPhone(cleanPhone)) {
      return { ok: false, message: 'Số điện thoại này đã được tài khoản khác sử dụng.' };
    }
    const code = this.cryptoHasher.generateSixDigitOtp();
    this.phoneChangeOtpChallenge = {
      oldPhone: this.activeUser.phone,
      newPhone: cleanPhone,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
    };
    return { ok: true, code, hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).` };
  }

  async confirmPhoneChangeOtp({ newPhone, code }) {
    if (!this.activeUser) {
      return { ok: false, expired: true, message: 'Vui lòng đăng nhập lại.' };
    }

    if (this.apiClient && this.phoneChangeChallengeId) {
      try {
        const previousPhone = this.activeUser.phone;
        const { ok, data } = await this.apiClient.request('/api/auth/phone-change/confirm-otp', {
          method: 'POST',
          body: { challengeId: this.phoneChangeChallengeId, newPhone, code },
        });
        if (!ok) {
          if (data.expired) this.clearPhoneChangeOtp();
          return { ok: false, expired: Boolean(data.expired), message: data.message };
        }
        this.#hydrateContext(data);
        this.#setActiveUser(data.user);
        this.clearPhoneChangeOtp();
        this.eventBus.emit('auth:profile-updated', { previousPhone, user: this.currentUser });
        return { ok: true, user: this.currentUser, message: data.message };
      } catch {
        // fallback
      }
    }

    if (!this.phoneChangeOtpChallenge) {
      return { ok: false, expired: true, message: 'Vui lòng bấm Gửi mã để nhận mã OTP.' };
    }
    if (Date.now() >= this.phoneChangeOtpChallenge.expiresAt) {
      this.clearPhoneChangeOtp();
      return { ok: false, expired: true, message: 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.' };
    }
    const cleanPhone = String(newPhone || '').trim();
    const cleanCode = String(code || '').trim();
    if (cleanCode !== this.phoneChangeOtpChallenge.code) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }
    const result = await this.updateProfile({
      name: this.activeUser.name,
      gender: this.activeUser.gender,
      phone: cleanPhone,
    });
    if (!result.ok) return { ok: false, expired: false, message: result.message };
    this.clearPhoneChangeOtp();
    return {
      ok: true,
      user: result.user,
      message: 'Đã xác nhận OTP và cập nhật số điện thoại mới.',
    };
  }

  async requestAccountPasswordOtp() {
    if (!this.activeUser) {
      return { ok: false, message: 'Bạn cần đăng nhập để thực hiện thao tác này.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          '/api/auth/password-change/request-otp',
          { method: 'POST' }
        );
        if (!ok) return { ok: false, message: data.message };
        this.accountPasswordChallengeId = data.challengeId;
        return { ok: true, code: data.code, hint: data.hint };
      } catch {
        // fallback
      }
    }

    const code = this.cryptoHasher.generateSixDigitOtp();
    this.accountPasswordOtpChallenge = {
      phone: this.activeUser.phone,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
      verified: false,
    };
    return { ok: true, code, hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).` };
  }

  async verifyAccountPasswordOtp(code) {
    if (!this.activeUser) {
      return { ok: false, expired: true, message: 'Vui lòng đăng nhập lại.' };
    }

    if (this.apiClient && this.accountPasswordChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/password-change/verify-otp', {
          method: 'POST',
          body: { challengeId: this.accountPasswordChallengeId, code },
        });
        if (!ok) {
          if (data.expired) this.clearAccountPasswordOtp();
          return { ok: false, expired: Boolean(data.expired), message: data.message };
        }
        return { ok: true, message: data.message };
      } catch {
        // fallback
      }
    }

    if (!this.accountPasswordOtpChallenge) {
      return { ok: false, expired: true, message: 'Vui lòng bấm Gửi mã để nhận mã OTP.' };
    }
    if (String(code || '').trim() !== this.accountPasswordOtpChallenge.code) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }
    this.accountPasswordOtpChallenge.verified = true;
    return { ok: true, message: 'Xác nhận OTP thành công. Bạn có thể nhập mật khẩu mới.' };
  }

  async changePasswordAfterOtp({ newPassword, confirmPassword }) {
    if (!this.activeUser) {
      return { ok: false, expired: true, message: 'Vui lòng đăng nhập lại.' };
    }

    if (this.apiClient && this.accountPasswordChallengeId) {
      try {
        const { ok, data } = await this.apiClient.request('/api/auth/password-change/confirm', {
          method: 'POST',
          body: {
            challengeId: this.accountPasswordChallengeId,
            newPassword,
            confirmPassword,
          },
        });
        if (!ok) {
          if (data.expired) this.clearAccountPasswordOtp();
          return {
            ok: false,
            expired: Boolean(data.expired),
            field: data.field,
            message: data.message,
          };
        }
        this.clearAccountPasswordOtp();
        return { ok: true, message: data.message };
      } catch {
        // fallback
      }
    }

    if (!newPassword) {
      return { ok: false, expired: false, field: 'newPassword', message: 'Vui lòng nhập mật khẩu mới.' };
    }
    if (newPassword !== confirmPassword) {
      return {
        ok: false,
        expired: false,
        field: 'confirmPassword',
        message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.',
      };
    }
    const existing = this.accountRepository.findByPhone(this.activeUser.phone);
    if (existing) {
      const salt = this.cryptoHasher.generateSalt();
      const verifier = await this.cryptoHasher.deriveVerifier(newPassword, salt);
      this.accountRepository.upsert({ ...existing, salt, verifier });
    }
    this.clearAccountPasswordOtp();
    return { ok: true, message: 'Mật khẩu tài khoản của bạn đã được thay đổi thành công.' };
  }

  clearSignupOtp() {
    this.signupChallengeId = '';
    this.signupOtpChallenge = null;
  }

  clearAccountPasswordOtp() {
    this.accountPasswordChallengeId = '';
    this.accountPasswordOtpChallenge = null;
  }

  clearPhoneChangeOtp() {
    this.phoneChangeChallengeId = '';
    this.phoneChangeOtpChallenge = null;
  }

  clearOtpChallenge() {
    this.recoverChallengeId = '';
    this.otpChallenge = null;
  }

  #hydrateContext(data) {
    if (this.onContextHydrated) {
      this.onContextHydrated({
        addresses: Array.isArray(data.addresses) ? data.addresses : undefined,
        orders: Array.isArray(data.orders) ? data.orders : undefined,
      });
    }
  }

  async #prepareLocalAccount({ name, gender, phone, password, confirmPassword }) {
    const cleanPhone = String(phone || '').trim();
    if (!this.isValidPhone(cleanPhone)) {
      return { ok: false, field: 'phone', message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
    }
    if (!password) {
      return { ok: false, field: 'password', message: 'Vui lòng nhập mật khẩu.' };
    }
    if (password !== confirmPassword) {
      return { ok: false, field: 'confirm', message: 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.' };
    }
    if (this.accountRepository.hasPhone(cleanPhone)) {
      return { ok: false, field: 'phone', message: 'Số điện thoại này đã đăng ký. Bạn có thể chuyển sang đăng nhập.' };
    }
    const salt = this.cryptoHasher.generateSalt();
    const verifier = await this.cryptoHasher.deriveVerifier(password, salt);
    return {
      ok: true,
      account: {
        phone: cleanPhone,
        name: String(name || '').trim(),
        gender: gender || 'Nam',
        salt,
        verifier,
      },
    };
  }

  #setActiveUser(account) {
    this.activeUser = {
      phone: account.phone,
      name: account.name,
      gender: account.gender,
      role: account.role || 'customer',
    };
    this.eventBus.emit('auth:changed', { user: this.currentUser });
  }
}
