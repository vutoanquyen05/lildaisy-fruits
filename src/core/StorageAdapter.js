/**
 * StorageAdapter — Giao diện trừu tượng cho tầng lưu trữ (DIP & LSP).
 * Các Repository chỉ phụ thuộc vào giao diện này, cho phép thay thế linh hoạt
 * giữa RAM (trong phiên), LocalStorage, SessionStorage hoặc API sau này.
 */
export class StorageAdapter {
  /**
   * @param {string} _key
   * @param {any} [fallback=null]
   * @returns {any}
   */
  get(_key, fallback = null) {
    throw new Error('StorageAdapter.get() cần được lớp con cài đặt.');
  }

  /**
   * @param {string} _key
   * @param {any} _value
   */
  set(_key, _value) {
    throw new Error('StorageAdapter.set() cần được lớp con cài đặt.');
  }

  /**
   * @param {string} _key
   */
  remove(_key) {
    throw new Error('StorageAdapter.remove() cần được lớp con cài đặt.');
  }
}

/**
 * InMemoryStorageAdapter — Lưu dữ liệu tạm thời trong phiên làm việc hiện tại.
 * Phù hợp cho Tài khoản & Đơn hàng tạm thời trước khi tích hợp Backend/DB.
 */
export class InMemoryStorageAdapter extends StorageAdapter {
  constructor() {
    super();
    /** @type {Map<string, string>} */
    this.store = new Map();
  }

  get(key, fallback = null) {
    if (!this.store.has(key)) return fallback;
    try {
      return JSON.parse(this.store.get(key));
    } catch {
      return fallback;
    }
  }

  set(key, value) {
    this.store.set(key, JSON.stringify(value));
  }

  remove(key) {
    this.store.delete(key);
  }
}

/**
 * WebStorageAdapter — Bọc an toàn quanh window.localStorage / sessionStorage.
 * Tự động rơi về bộ nhớ RAM nếu trình duyệt chặn quyền truy cập Storage.
 */
export class WebStorageAdapter extends StorageAdapter {
  /**
   * @param {'localStorage' | 'sessionStorage'} [storageType='localStorage']
   */
  constructor(storageType = 'localStorage') {
    super();
    this.fallbackAdapter = new InMemoryStorageAdapter();
    this.nativeStorage = null;

    try {
      const candidate = window[storageType];
      const probeKey = '__lildaisy_storage_probe__';
      candidate.setItem(probeKey, '1');
      candidate.removeItem(probeKey);
      this.nativeStorage = candidate;
    } catch {
      this.nativeStorage = null;
    }
  }

  get(key, fallback = null) {
    if (!this.nativeStorage) return this.fallbackAdapter.get(key, fallback);
    try {
      const raw = this.nativeStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  set(key, value) {
    if (!this.nativeStorage) {
      this.fallbackAdapter.set(key, value);
      return;
    }
    try {
      this.nativeStorage.setItem(key, JSON.stringify(value));
    } catch {
      this.fallbackAdapter.set(key, value);
    }
  }

  remove(key) {
    if (!this.nativeStorage) {
      this.fallbackAdapter.remove(key);
      return;
    }
    try {
      this.nativeStorage.removeItem(key);
    } catch {
      this.fallbackAdapter.remove(key);
    }
  }
}
