import { CartItem } from '../models/CartItem.js';

/**
 * CartRepository — Phụ trách đọc/ghi dữ liệu giỏ hàng qua StorageAdapter.
 */
export class CartRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {import('./CatalogRepository.js').CatalogRepository} catalogRepository
   * @param {string} [storageKey='lildaisy.cart.v1']
   */
  constructor(storage, catalogRepository, storageKey = 'lildaisy.cart.v1') {
    this.storage = storage;
    this.catalogRepository = catalogRepository;
    this.storageKey = storageKey;
  }

  /**
   * Đọc và lọc các dòng giỏ hàng hợp lệ.
   * @returns {CartItem[]}
   */
  loadItems() {
    const rawList = this.storage.get(this.storageKey, []);
    if (!Array.isArray(rawList)) return [];

    return rawList
      .map(entry => CartItem.fromJSON(entry))
      .filter(item => item !== null && this.catalogRepository.exists(item.productId));
  }

  /**
   * Lưu danh sách dòng giỏ hàng.
   * @param {CartItem[]} items
   */
  saveItems(items) {
    this.storage.set(
      this.storageKey,
      items.map(item => item.toJSON())
    );
  }
}
