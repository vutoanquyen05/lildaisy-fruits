/**
 * StorageAdapter — Giao diện trừu tượng cho tầng lưu trữ (DIP & LSP).
 */
export class StorageAdapter {
  get(_key, _fallback = null) {
    throw new Error('StorageAdapter.get() cần được lớp con cài đặt.');
  }

  set(_key, _value) {
    throw new Error('StorageAdapter.set() cần được lớp con cài đặt.');
  }

  remove(_key) {
    throw new Error('StorageAdapter.remove() cần được lớp con cài đặt.');
  }
}

/**
 * InMemoryStorageAdapter — Lưu dữ liệu tạm trong bộ nhớ RAM nếu LocalStorage bị chặn.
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
      const probeKey = '__lildaisy_admin_probe__';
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
