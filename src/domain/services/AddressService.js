import { Address } from '../models/Address.js';

/**
 * AddressService — Nghiệp vụ quản lý sổ địa chỉ giao hàng của tài khoản đang đăng nhập.
 */
export class AddressService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AddressRepository.js').AddressRepository} deps.addressRepository
   * @param {import('./AuthService.js').AuthService} deps.authService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ addressRepository, authService, eventBus }) {
    this.addressRepository = addressRepository;
    this.authService = authService;
    this.eventBus = eventBus;

    // Đồng bộ ownerPhone khi khách hàng đổi số điện thoại tài khoản
    this.eventBus.on('auth:profile-updated', ({ previousPhone, user }) => {
      if (!user || previousPhone === user.phone) return;
      const all = this.addressRepository.getAll();
      let changed = false;
      const updated = all.map(entry => {
        if (entry.ownerPhone === previousPhone) {
          changed = true;
          return { ...entry, ownerPhone: user.phone };
        }
        return entry;
      });
      if (changed) {
        this.addressRepository.saveAll(updated);
      }
    });
  }

  /**
   * Lấy toàn bộ địa chỉ của tài khoản hiện tại.
   * @returns {Address[]}
   */
  getCurrentUserAddresses() {
    const user = this.authService.currentUser;
    if (!user) return [];
    return this.addressRepository.findByOwner(user.phone);
  }

  /**
   * Lấy địa chỉ mặc định của tài khoản hiện tại (nếu có).
   * @returns {Address | null}
   */
  getDefaultAddress() {
    return this.getCurrentUserAddresses().find(addr => addr.isDefault) || null;
  }

  /**
   * Thêm địa chỉ mới cho tài khoản đang đăng nhập.
   * Chỉ cho phép tối đa 1 địa chỉ mặc định; bật mặc định ở địa chỉ mới sẽ tắt ở địa chỉ cũ.
   * @param {object} payload
   * @param {string} payload.provinceCity
   * @param {string} payload.detailAddress
   * @param {string} payload.contactName
   * @param {string} payload.contactPhone
   * @param {boolean} [payload.isDefault=false]
   */
  addAddress({
    provinceCity,
    detailAddress,
    contactName,
    contactPhone,
    isDefault = false,
  }) {
    const user = this.authService.currentUser;
    if (!user) {
      return { ok: false, field: 'provinceCity', message: 'Bạn cần đăng nhập để thêm địa chỉ.' };
    }

    const cleanProvince = String(provinceCity || '').trim();
    const cleanDetail = String(detailAddress || '').trim();
    const cleanContactName = String(contactName || '').trim();
    const cleanContactPhone = String(contactPhone || '').trim();

    if (!cleanProvince) {
      return { ok: false, field: 'provinceCity', message: 'Vui lòng nhập Tỉnh/Thành phố.' };
    }
    if (!cleanDetail) {
      return {
        ok: false,
        field: 'detailAddress',
        message: 'Vui lòng nhập Phường/Xã, tên đường, tòa nhà, số nhà.',
      };
    }
    if (!cleanContactName) {
      return { ok: false, field: 'contactName', message: 'Vui lòng nhập họ và tên liên hệ.' };
    }
    if (!cleanContactPhone) {
      return {
        ok: false,
        field: 'contactPhone',
        message: 'Vui lòng nhập số điện thoại liên hệ.',
      };
    }
    if (!this.authService.isValidPhone(cleanContactPhone)) {
      return {
        ok: false,
        field: 'contactPhone',
        message: 'Số điện thoại liên hệ phải gồm 10 chữ số, bắt đầu bằng 0.',
      };
    }

    const shouldBeDefault = Boolean(isDefault);

    const newAddress = new Address({
      id: typeof crypto?.randomUUID === 'function' ? crypto.randomUUID() : `addr-${Date.now()}`,
      ownerPhone: user.phone,
      provinceCity: cleanProvince,
      detailAddress: cleanDetail,
      contactName: cleanContactName,
      contactPhone: cleanContactPhone,
      isDefault: shouldBeDefault,
      createdAt: Date.now(),
    });

    const all = this.addressRepository.getAll().map(entry =>
      shouldBeDefault && entry.ownerPhone === user.phone ? { ...entry, isDefault: false } : entry
    );
    all.unshift({ ...newAddress });
    this.addressRepository.saveAll(all);
    this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });

    return {
      ok: true,
      address: newAddress,
      message: 'Đã lưu địa chỉ mới.',
    };
  }

  /**
   * Đặt một địa chỉ làm mặc định cho tài khoản hiện tại.
   * @param {string} addressId
   */
  setDefaultAddress(addressId) {
    const user = this.authService.currentUser;
    if (!user) return false;

    let updatedAny = false;
    const all = this.addressRepository.getAll().map(entry => {
      if (entry.ownerPhone !== user.phone) return entry;
      const nextDefault = entry.id === addressId;
      if (nextDefault) updatedAny = true;
      return { ...entry, isDefault: nextDefault };
    });

    if (updatedAny) {
      this.addressRepository.saveAll(all);
      this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
    }
    return updatedAny;
  }

  /**
   * Xóa một địa chỉ của tài khoản hiện tại.
   * @param {string} addressId
   */
  deleteAddress(addressId) {
    const user = this.authService.currentUser;
    if (!user) return false;

    const target = this.addressRepository.findById(addressId);
    if (!target || target.ownerPhone !== user.phone) return false;

    this.addressRepository.deleteById(addressId);

    if (target.isDefault) {
      const remaining = this.addressRepository.findByOwner(user.phone);
      if (remaining.length > 0) {
        this.setDefaultAddress(remaining[0].id);
        return true;
      }
    }

    this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
    return true;
  }
}
