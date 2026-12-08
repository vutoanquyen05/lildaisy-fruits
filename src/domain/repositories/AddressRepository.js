import { BaseRepository } from '../../core/BaseRepository.js';
import { Address } from '../models/Address.js';

/**
 * AddressRepository — Quản lý lưu trữ sổ địa chỉ khách hàng (kế thừa BaseRepository).
 */
export class AddressRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.addresses.session']
   */
  constructor(storage, storageKey = 'lildaisy.addresses.session') {
    super(storage, storageKey, 'id');
  }

  /**
   * Lấy danh sách địa chỉ của một tài khoản (địa chỉ mặc định lên đầu).
   * @param {string} ownerPhone
   * @returns {Address[]}
   */
  findByOwner(ownerPhone) {
    return this.getAll()
      .filter(raw => raw.ownerPhone === ownerPhone)
      .map(raw => new Address(raw))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt - a.createdAt);
  }
}
