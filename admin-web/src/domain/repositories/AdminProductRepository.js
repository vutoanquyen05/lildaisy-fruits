import { BaseRepository } from '../../core/BaseRepository.js';
import { AdminProduct } from '../models/AdminProduct.js';
import { INITIAL_PRODUCTS, getSeedProductImage } from '../data/seedData.js';

function resolveProductImage(raw) {
  if (raw.image === undefined) {
    return getSeedProductImage(raw.id);
  }
  const normalized = String(raw.image || '')
    .trim()
    .replace(/^\.\.\/client-web\/images\//, '../images/');
  if (normalized.startsWith('images/')) {
    return `../${normalized}`;
  }
  return normalized;
}

/**
 * AdminProductRepository — Lưu trữ và truy vấn danh mục sản phẩm cho trang quản lý.
 */
export class AdminProductRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.admin.products.v1']
   */
  constructor(storage, storageKey = 'lildaisy.admin.products.v1') {
    super(storage, storageKey, 'id');
    if (this.storage.get(this.storageKey, null) === null) {
      this.saveAll(INITIAL_PRODUCTS);
    }
  }

  /**
   * Lấy toàn bộ danh sách sản phẩm.
   * @returns {AdminProduct[]}
   */
  findAllProducts() {
    return this.getAll().map(
      raw =>
        new AdminProduct({
          ...raw,
          image: resolveProductImage(raw),
        })
    );
  }

  /**
   * Tìm sản phẩm theo ID.
   * @param {number} productId
   * @returns {AdminProduct | null}
   */
  findProductById(productId) {
    const raw = this.findById(Number(productId));
    return raw
      ? new AdminProduct({
          ...raw,
          image: resolveProductImage(raw),
        })
      : null;
  }

  /**
   * Tạo ID số tự tăng an toàn khi thêm mới.
   * @returns {number}
   */
  nextId() {
    const ids = this.getAll().map(item => Number(item.id) || 0);
    return (ids.length > 0 ? Math.max(...ids) : 300) + 1;
  }
}
