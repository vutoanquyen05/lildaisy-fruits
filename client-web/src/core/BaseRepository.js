/**
 * BaseRepository — Lớp cơ sở quản lý tập thực thể thông qua StorageAdapter.
 * Khi nâng cấp sang REST API / Supabase sau này, chỉ cần kế thừa lớp này hoặc
 * viết lớp Repository tương ứng giữ nguyên hợp đồng phương thức.
 */
export class BaseRepository {
  /**
   * @param {import('./StorageAdapter.js').StorageAdapter} storage
   * @param {string} storageKey
   * @param {string} [idField='id']
   */
  constructor(storage, storageKey, idField = 'id') {
    this.storage = storage;
    this.storageKey = storageKey;
    this.idField = idField;
  }

  /**
   * Đọc toàn bộ danh sách bản ghi.
   * @returns {Array<Record<string, any>>}
   */
  getAll() {
    const records = this.storage.get(this.storageKey, []);
    return Array.isArray(records) ? records : [];
  }

  /**
   * Ghi đè toàn bộ danh sách bản ghi.
   * @param {Array<Record<string, any>>} records
   */
  saveAll(records) {
    this.storage.set(this.storageKey, records);
  }

  /**
   * Tìm một bản ghi theo khóa chính.
   * @param {string | number} id
   * @returns {Record<string, any> | undefined}
   */
  findById(id) {
    return this.getAll().find(item => item[this.idField] === id);
  }

  /**
   * Thêm mới hoặc cập nhật bản ghi theo khóa chính.
   * @param {Record<string, any>} entity
   * @returns {Record<string, any>}
   */
  upsert(entity) {
    const all = this.getAll();
    const index = all.findIndex(item => item[this.idField] === entity[this.idField]);
    if (index >= 0) {
      all[index] = { ...all[index], ...entity };
    } else {
      all.push({ ...entity });
    }
    this.saveAll(all);
    return entity;
  }

  /**
   * Xóa bản ghi theo khóa chính.
   * @param {string | number} id
   */
  deleteById(id) {
    const filtered = this.getAll().filter(item => item[this.idField] !== id);
    this.saveAll(filtered);
  }

  /**
   * Xóa toàn bộ dữ liệu của repository.
   */
  clear() {
    this.storage.remove(this.storageKey);
  }
}
