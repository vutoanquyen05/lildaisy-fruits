import { Address } from '../models/Address.js';

/**
 * AddressService — Nghiệp vụ quản lý sổ địa chỉ giao hàng của tài khoản đang đăng nhập,
 * đồng bộ trực tiếp với PostgreSQL qua ApiClient.
 */
export class AddressService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AddressRepository.js').AddressRepository} deps.addressRepository
   * @param {import('./AuthService.js').AuthService} deps.authService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ addressRepository, authService, eventBus, apiClient = null }) {
    this.addressRepository = addressRepository;
    this.authService = authService;
    this.eventBus = eventBus;
    this.apiClient = apiClient;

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

  getCurrentUserAddresses() {
    const user = this.authService.currentUser;
    if (!user) return [];
    return this.addressRepository.findByOwner(user.phone);
  }

  getDefaultAddress() {
    return this.getCurrentUserAddresses().find(addr => addr.isDefault) || null;
  }

  async addAddress({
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

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/addresses', {
          method: 'POST',
          body: {
            provinceCity: cleanProvince,
            detailAddress: cleanDetail,
            contactName: cleanContactName,
            contactPhone: cleanContactPhone,
            isDefault: Boolean(isDefault),
          },
        });
        if (!ok) {
          return { ok: false, field: data.field || 'provinceCity', message: data.message };
        }
        this.addressRepository.saveAll(data.addresses || []);
        this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
        return {
          ok: true,
          address: new Address(data.address),
          message: data.message || 'Đã lưu địa chỉ mới.',
        };
      } catch {
        // Dự phòng cục bộ nếu máy chủ chưa bật
      }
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

    return { ok: true, address: newAddress, message: 'Đã lưu địa chỉ mới.' };
  }

  async setDefaultAddress(addressId) {
    const user = this.authService.currentUser;
    if (!user) return false;

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/addresses/${encodeURIComponent(addressId)}/default`,
          { method: 'PATCH' }
        );
        if (!ok) return false;
        this.addressRepository.saveAll(data.addresses || []);
        this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
        return true;
      } catch {
        // fallback
      }
    }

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

  async deleteAddress(addressId) {
    const user = this.authService.currentUser;
    if (!user) return false;

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/addresses/${encodeURIComponent(addressId)}`,
          { method: 'DELETE' }
        );
        if (!ok) return false;
        this.addressRepository.saveAll(data.addresses || []);
        this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
        return true;
      } catch {
        // fallback
      }
    }

    const target = this.addressRepository.findById(addressId);
    if (!target || target.ownerPhone !== user.phone) return false;
    this.addressRepository.deleteById(addressId);

    if (target.isDefault) {
      const remaining = this.addressRepository.findByOwner(user.phone);
      if (remaining.length > 0) {
        return this.setDefaultAddress(remaining[0].id);
      }
    }

    this.eventBus.emit('addresses:changed', { ownerPhone: user.phone });
    return true;
  }
}
