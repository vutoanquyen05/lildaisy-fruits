import { BaseRepository } from '../../core/BaseRepository.js';

/**
 * AccountRepository — Quản lý lưu trữ tài khoản khách hàng (kế thừa BaseRepository).
 * Hiện tại nhận InMemoryStorageAdapter (lưu tạm trong phiên).
 * Khi kết nối Backend/Database sau này, chỉ cần kế thừa hoặc thay thế lớp này.
 */
export class AccountRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.accounts.session']
   */
  constructor(storage, storageKey = 'lildaisy.accounts.session') {
    super(storage, storageKey, 'phone');
  }

  /**
   * Tìm tài khoản theo số điện thoại.
   * @param {string} phone
   */
  findByPhone(phone) {
    return this.findById(phone);
  }

  /**
   * Kiểm tra số điện thoại đã đăng ký hay chưa.
   * @param {string} phone
   * @returns {boolean}
   */
  hasPhone(phone) {
    return Boolean(this.findByPhone(phone));
  }
}
