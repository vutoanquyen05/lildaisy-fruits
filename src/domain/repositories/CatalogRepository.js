import { createProductFromApiRecord } from '../models/Product.js';

/**
 * CatalogRepository — Cung cấp truy vấn danh mục sản phẩm tách biệt khỏi nguồn dữ liệu.
 */
export class CatalogRepository {
  /**
   * @param {object} collections
   * @param {ReadonlyArray<import('../models/Product.js').Product>} collections.baskets
   * @param {ReadonlyArray<import('../models/Product.js').Product>} collections.boxes
   * @param {ReadonlyArray<import('../models/Product.js').Product>} collections.fruits
   */
  constructor({ baskets = [], boxes = [], fruits = [] }) {
    this.#setCollections({ baskets, boxes, fruits });
  }

  #setCollections({ baskets = [], boxes = [], fruits = [] }) {
    this.collections = {
      baskets: [...baskets],
      boxes: [...boxes],
      fruits: [...fruits],
    };
    /** @type {Map<number, import('../models/Product.js').Product>} */
    this.productMap = new Map(
      [...baskets, ...boxes, ...fruits].map(product => [product.id, product])
    );
  }

  /**
   * Đồng bộ danh mục sản phẩm mới nhất từ PostgreSQL API.
   * @param {Array<Record<string, any>>} records
   */
  replaceFromApiRecords(records) {
    const grouped = { baskets: [], boxes: [], fruits: [] };
    for (const row of records) {
      if (row.active === false) continue;
      const product = createProductFromApiRecord(row);
      if (row.group === 'boxes') grouped.boxes.push(product);
      else if (row.group === 'fruits') grouped.fruits.push(product);
      else grouped.baskets.push(product);
    }
    this.#setCollections(grouped);
  }

  /**
   * Lấy danh sách sản phẩm theo mã bộ sưu tập ('baskets' | 'boxes' | 'fruits').
   * @param {'baskets' | 'boxes' | 'fruits'} collectionKey
   * @returns {import('../models/Product.js').Product[]}
   */
  getCollection(collectionKey) {
    return [...(this.collections[collectionKey] || [])];
  }

  /**
   * Tìm sản phẩm theo ID.
   * @param {number} productId
   * @returns {import('../models/Product.js').Product | undefined}
   */
  findById(productId) {
    return this.productMap.get(productId);
  }

  /**
   * Kiểm tra sản phẩm có tồn tại trong danh mục hay không.
   * @param {number} productId
   * @returns {boolean}
   */
  exists(productId) {
    return this.productMap.has(productId);
  }

  /**
   * Trích xuất danh sách nhãn phân loại duy nhất (kèm 'Tất cả' ở đầu, các nhãn còn lại xếp theo chữ cái).
   * @param {'baskets' | 'fruits'} collectionKey
   * @returns {string[]}
   */
  getCategories(collectionKey) {
    const items = this.getCollection(collectionKey);
    const uniqueSorted = [...new Set(items.map(item => item.category))].sort((a, b) =>
      a.localeCompare(b, 'vi', { sensitivity: 'base' })
    );
    return ['Tất cả', ...uniqueSorted];
  }
}
