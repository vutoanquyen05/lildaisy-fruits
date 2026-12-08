const PHONE_PATTERN = /^0\d{9}$/;
const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút

/**
 * AuthService — Quản lý đăng ký, đăng nhập, phiên người dùng và khôi phục mật khẩu OTP.
 * Phụ thuộc vào AccountRepository & CryptoHasher qua Dependency Injection (DIP).
 */
export class AuthService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AccountRepository.js').AccountRepository} deps.accountRepository
   * @param {import('./CryptoHasher.js').CryptoHasher} deps.cryptoHasher
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ accountRepository, cryptoHasher, eventBus }) {
    this.accountRepository = accountRepository;
    this.cryptoHasher = cryptoHasher;
    this.eventBus = eventBus;

    /** @type {{ phone: string, name: string, gender: string } | null} */
    this.activeUser = null;
    /** @type {{ phone: string, code: string, expiresAt: number, verified: boolean } | null} */
    this.otpChallenge = null;
    /** @type {{ oldPhone: string, newPhone: string, code: string, expiresAt: number } | null} */
    this.phoneChangeOtpChallenge = null;
    /** @type {{ phone: string, code: string, expiresAt: number, verified: boolean } | null} */
    this.accountPasswordOtpChallenge = null;
    /** @type {{ phone: string, name: string, gender: string, salt: string, verifier: string, code: string, expiresAt: number } | null} */
    this.signupOtpChallenge = null;
  }

  get isAuthenticated() {
    return this.activeUser !== null;
  }

  get currentUser() {
    return this.activeUser ? { ...this.activeUser } : null;
  }

  /**
   * Kiểm tra định dạng số điện thoại 10 chữ số bắt đầu bằng 0.
   * @param {string} phone
   * @returns {boolean}
   */
  isValidPhone(phone) {
    return PHONE_PATTERN.test(String(phone || '').trim());
  }

  /**
   * Đăng ký tài khoản mới trực tiếp (giữ cho khả năng tương thích ngược).
   * @param {object} payload
   * @param {string} payload.name
   * @param {string} payload.gender
   * @param {string} payload.phone
   * @param {string} payload.password
   * @param {string} payload.confirmPassword
   */
  async register(payload) {
    const prepared = await this.#prepareNewAccount(payload);
    if (!prepared.ok) return prepared;

    this.accountRepository.upsert(prepared.account);
    this.#setActiveUser(prepared.account);
    return { ok: true, user: this.currentUser };
  }

  /**
   * Bước 1 Đăng ký: Kiểm tra thông tin, tạo verifier tạm và gửi mã OTP xác nhận số điện thoại.
   * @param {object} payload
   * @param {string} payload.name
   * @param {string} payload.gender
   * @param {string} payload.phone
   * @param {string} payload.password
   * @param {string} payload.confirmPassword
   */
  async requestSignupOtp(payload) {
    const prepared = await this.#prepareNewAccount(payload);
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

  /**
   * Gửi lại mã OTP mới cho phiên đăng ký đang chờ xác nhận số điện thoại.
   */
  resendSignupOtp() {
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

  /**
   * Bước 2 Đăng ký: Xác nhận mã OTP đúng để hoàn tất tạo tài khoản và đăng nhập phiên.
   * @param {string} code
   */
  confirmSignupOtp(code) {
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
    if (this.accountRepository.hasPhone(this.signupOtpChallenge.phone)) {
      this.clearSignupOtp();
      return {
        ok: false,
        expired: true,
        message: 'Số điện thoại này vừa được đăng ký. Vui lòng đăng nhập.',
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

  /**
   * Đăng nhập tài khoản hiện có.
   * @param {object} payload
   * @param {string} payload.phone
   * @param {string} payload.password
   */
  async login({ phone, password }) {
    if (!this.isValidPhone(phone)) {
      return { ok: false, field: 'phone', message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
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

  /**
   * Đăng xuất khỏi phiên hiện tại.
   */
  logout() {
    this.activeUser = null;
    this.eventBus.emit('auth:changed', { user: null });
  }

  /**
   * Bước 1 Quên mật khẩu: Tạo mã OTP thử nghiệm cho số điện thoại đã đăng ký.
   * @param {string} phone
   */
  requestPasswordOtp(phone) {
    if (!this.isValidPhone(phone) || !this.accountRepository.hasPhone(phone)) {
      return {
        ok: false,
        message: 'Vui lòng nhập số điện thoại đã đăng ký trong phiên này.',
      };
    }

    const code = this.cryptoHasher.generateSixDigitOtp();
    this.otpChallenge = {
      phone,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
      verified: false,
    };

    return {
      ok: true,
      code,
      hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`,
    };
  }

  /**
   * Bước 2 Quên mật khẩu: Kiểm tra mã OTP người dùng nhập trước khi mở bước đặt mật khẩu mới.
   * @param {object} payload
   * @param {string} payload.phone
   * @param {string} payload.code
   */
  verifyPasswordOtp({ phone, code }) {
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

  /**
   * Bước 3 Quên mật khẩu: Đặt mật khẩu mới sau khi phiên OTP đã được xác thực thành công.
   * @param {object} payload
   * @param {string} payload.phone
   * @param {string} payload.newPassword
   * @param {string} payload.confirmPassword
   */
  async resetPasswordAfterOtp({ phone, newPassword, confirmPassword }) {
    if (!this.otpChallenge || !this.otpChallenge.verified || this.otpChallenge.phone !== phone) {
      return { ok: false, expired: true, message: 'Phiên xác thực OTP không hợp lệ. Vui lòng lấy mã mới.' };
    }
    if (Date.now() >= this.otpChallenge.expiresAt) {
      this.clearOtpChallenge();
      return { ok: false, expired: true, message: 'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng lấy mã OTP mới.' };
    }

    const pendingChallenge = this.otpChallenge;
    const outcome = await this.#applyNewPassword({
      phone,
      newPassword,
      confirmPassword,
      isStillValid: () => pendingChallenge === this.otpChallenge,
    });
    if (!outcome.ok) return outcome;

    this.clearOtpChallenge();
    return {
      ok: true,
      phone,
      message: 'Mật khẩu của bạn đã được cập nhật thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    };
  }

  /**
   * Cập nhật thông tin cá nhân của tài khoản đang đăng nhập.
   * @param {object} payload
   * @param {string} payload.name
   * @param {string} payload.gender
   * @param {string} payload.phone
   */
  updateProfile({ name, gender, phone }) {
    if (!this.activeUser) {
      return { ok: false, field: 'name', message: 'Bạn cần đăng nhập để cập nhật thông tin.' };
    }

    const previousPhone = this.activeUser.phone;
    const cleanName = String(name || '').trim();
    const cleanGender = gender === 'Nữ' ? 'Nữ' : 'Nam';
    const cleanPhone = String(phone || '').trim();

    if (!this.isValidPhone(cleanPhone)) {
      return { ok: false, field: 'phone', message: 'Vui lòng nhập đúng 10 chữ số, bắt đầu bằng 0.' };
    }

    if (cleanPhone !== previousPhone && this.accountRepository.hasPhone(cleanPhone)) {
      return {
        ok: false,
        field: 'phone',
        message: 'Số điện thoại này đã được tài khoản khác sử dụng.',
      };
    }

    const existing = this.accountRepository.findByPhone(previousPhone);
    if (!existing) {
      return { ok: false, field: 'name', message: 'Không tìm thấy tài khoản hiện tại.' };
    }

    const updatedAccount = {
      ...existing,
      name: cleanName,
      gender: cleanGender,
      phone: cleanPhone,
    };

    if (cleanPhone !== previousPhone) {
      this.accountRepository.deleteById(previousPhone);
    }
    this.accountRepository.upsert(updatedAccount);
    this.#setActiveUser(updatedAccount);

    this.eventBus.emit('auth:profile-updated', {
      previousPhone,
      user: this.currentUser,
    });

    return {
      ok: true,
      user: this.currentUser,
      message: 'Đã cập nhật thông tin cá nhân.',
    };
  }

  /**
   * Tạo mã OTP xác nhận khi người dùng đổi sang số điện thoại mới.
   * @param {string} newPhone
   */
  requestPhoneChangeOtp(newPhone) {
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

    return {
      ok: true,
      code,
      hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`,
    };
  }

  /**
   * Xác nhận mã OTP và cập nhật ngay số điện thoại mới cho tài khoản.
   * @param {object} payload
   * @param {string} payload.newPhone
   * @param {string} payload.code
   */
  confirmPhoneChangeOtp({ newPhone, code }) {
    if (!this.activeUser || !this.phoneChangeOtpChallenge) {
      return { ok: false, expired: true, message: 'Vui lòng bấm Gửi mã để nhận mã OTP.' };
    }
    if (Date.now() >= this.phoneChangeOtpChallenge.expiresAt) {
      this.clearPhoneChangeOtp();
      return { ok: false, expired: true, message: 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.' };
    }
    const cleanPhone = String(newPhone || '').trim();
    const cleanCode = String(code || '').trim();
    if (
      this.phoneChangeOtpChallenge.oldPhone !== this.activeUser.phone ||
      this.phoneChangeOtpChallenge.newPhone !== cleanPhone
    ) {
      return { ok: false, expired: true, message: 'Số điện thoại đã thay đổi. Vui lòng gửi lại mã.' };
    }
    if (!cleanCode || cleanCode !== this.phoneChangeOtpChallenge.code) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }

    const result = this.updateProfile({
      name: this.activeUser.name,
      gender: this.activeUser.gender,
      phone: cleanPhone,
    });
    if (!result.ok) {
      return { ok: false, expired: false, message: result.message };
    }

    this.clearPhoneChangeOtp();
    return {
      ok: true,
      user: result.user,
      message: 'Đã xác nhận OTP và cập nhật số điện thoại mới.',
    };
  }

  /**
   * Bước 1 Đổi mật khẩu trong Tài khoản: Gửi OTP tới số điện thoại đã đăng ký của người dùng hiện tại.
   */
  requestAccountPasswordOtp() {
    if (!this.activeUser) {
      return { ok: false, message: 'Bạn cần đăng nhập để thực hiện thao tác này.' };
    }
    const code = this.cryptoHasher.generateSixDigitOtp();
    this.accountPasswordOtpChallenge = {
      phone: this.activeUser.phone,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
      verified: false,
    };

    return {
      ok: true,
      code,
      hint: `Mã thử cho bản demo: ${code} (hiệu lực 5 phút).`,
    };
  }

  /**
   * Bước 2 Đổi mật khẩu trong Tài khoản: Kiểm tra OTP đúng mới mở khóa phần nhập mật khẩu mới.
   * @param {string} code
   */
  verifyAccountPasswordOtp(code) {
    if (!this.activeUser || !this.accountPasswordOtpChallenge) {
      return { ok: false, expired: true, message: 'Vui lòng bấm Gửi mã để nhận mã OTP.' };
    }
    if (Date.now() >= this.accountPasswordOtpChallenge.expiresAt) {
      this.clearAccountPasswordOtp();
      return { ok: false, expired: true, message: 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.' };
    }
    if (
      this.accountPasswordOtpChallenge.phone !== this.activeUser.phone ||
      String(code || '').trim() !== this.accountPasswordOtpChallenge.code
    ) {
      return { ok: false, expired: false, message: 'Mã OTP chưa đúng.' };
    }

    this.accountPasswordOtpChallenge.verified = true;
    return { ok: true, message: 'Xác nhận OTP thành công. Bạn có thể nhập mật khẩu mới.' };
  }

  /**
   * Bước 3 Đổi mật khẩu trong Tài khoản: Lưu mật khẩu mới sau khi đã xác thực OTP.
   * @param {object} payload
   * @param {string} payload.newPassword
   * @param {string} payload.confirmPassword
   */
  async changePasswordAfterOtp({ newPassword, confirmPassword }) {
    if (
      !this.activeUser ||
      !this.accountPasswordOtpChallenge ||
      !this.accountPasswordOtpChallenge.verified ||
      this.accountPasswordOtpChallenge.phone !== this.activeUser.phone
    ) {
      return { ok: false, expired: true, message: 'Vui lòng gửi và xác nhận OTP trước khi đổi mật khẩu.' };
    }
    if (Date.now() >= this.accountPasswordOtpChallenge.expiresAt) {
      this.clearAccountPasswordOtp();
      return { ok: false, expired: true, message: 'Phiên xác thực OTP đã hết hạn. Vui lòng gửi lại mã mới.' };
    }

    const pendingChallenge = this.accountPasswordOtpChallenge;
    const outcome = await this.#applyNewPassword({
      phone: this.activeUser.phone,
      newPassword,
      confirmPassword,
      isStillValid: () => pendingChallenge === this.accountPasswordOtpChallenge,
    });
    if (!outcome.ok) return outcome;

    this.clearAccountPasswordOtp();
    return {
      ok: true,
      message: 'Mật khẩu tài khoản của bạn đã được thay đổi thành công.',
    };
  }

  clearSignupOtp() {
    this.signupOtpChallenge = null;
  }

  clearAccountPasswordOtp() {
    this.accountPasswordOtpChallenge = null;
  }

  clearPhoneChangeOtp() {
    this.phoneChangeOtpChallenge = null;
  }

  clearOtpChallenge() {
    this.otpChallenge = null;
  }

  async #prepareNewAccount({ name, gender, phone, password, confirmPassword }) {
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

  async #applyNewPassword({ phone, newPassword, confirmPassword, isStillValid }) {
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

    const salt = this.cryptoHasher.generateSalt();
    const verifier = await this.cryptoHasher.deriveVerifier(newPassword, salt);

    if (!isStillValid()) {
      return { ok: false, expired: true, message: 'Phiên xác thực đã thay đổi. Vui lòng thử lại.' };
    }

    const existing = this.accountRepository.findByPhone(phone);
    if (!existing) {
      return { ok: false, expired: true, message: 'Không tìm thấy tài khoản tương ứng.' };
    }

    this.accountRepository.upsert({ ...existing, salt, verifier });
    return { ok: true };
  }

  #setActiveUser(account) {
    this.activeUser = {
      phone: account.phone,
      name: account.name,
      gender: account.gender,
    };
    this.eventBus.emit('auth:changed', { user: this.currentUser });
  }
}
