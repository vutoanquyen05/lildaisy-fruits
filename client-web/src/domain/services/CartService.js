import { CartItem } from '../models/CartItem.js';

/**
 * CartService — Quản lý toàn bộ nghiệp vụ giỏ hàng (SRP).
 * Mọi thay đổi đều đồng bộ xuống CartRepository và phát sự kiện 'cart:updated'.
 */
export class CartService {
  /**
   * @param {object} deps
   * @param {import('../repositories/CartRepository.js').CartRepository} deps.cartRepository
   * @param {import('../repositories/CatalogRepository.js').CatalogRepository} deps.catalogRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ cartRepository, catalogRepository, eventBus }) {
    this.cartRepository = cartRepository;
    this.catalogRepository = catalogRepository;
    this.eventBus = eventBus;
    /** @type {CartItem[]} */
    this.items = this.cartRepository.loadItems();
  }

  /** Tổng số lượng sản phẩm trong giỏ */
  get totalCount() {
    return this.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  /** Tổng tiền tạm tính (VNĐ) */
  get totalAmount() {
    return this.items.reduce((sum, item) => {
      const product = this.catalogRepository.findById(item.productId);
      return sum + (product ? product.price * item.quantity : 0);
    }, 0);
  }

  get isEmpty() {
    return this.items.length === 0;
  }

  /**
   * Trả về danh sách dòng giỏ hàng kèm thông tin sản phẩm đầy đủ cho View.
   */
  getDetailedItems() {
    return this.items
      .map((item, index) => {
        const product = this.catalogRepository.findById(item.productId);
        if (!product) return null;
        return {
          index,
          product,
          quantity: item.quantity,
          note: item.note,
          lineTotal: product.price * item.quantity,
        };
      })
      .filter(Boolean);
  }

  /**
   * Thêm sản phẩm vào giỏ hàng (gộp số lượng nếu trùng cả ID lẫn lời chúc/ghi chú).
   * @param {number} productId
   * @param {string} [note='']
   */
  addItem(productId, note = '') {
    if (!this.catalogRepository.exists(productId)) return;
    const cleanNote = String(note).trim();
    const existing = this.items.find(line => line.matches(productId, cleanNote));

    if (existing) {
      existing.quantity += 1;
    } else {
      this.items.push(new CartItem({ productId, note: cleanNote, quantity: 1 }));
    }
    this.#persistAndNotify();
  }

  /**
   * Cập nhật số lượng dòng giỏ hàng tại vị trí index (xóa nếu quantity === 0).
   * @param {number} index
   * @param {number} quantity
   */
  setItemQuantity(index, quantity) {
    const line = this.items[index];
    if (!line || !Number.isSafeInteger(quantity) || quantity < 0) return;

    if (quantity === 0) {
      this.items.splice(index, 1);
    } else {
      line.quantity = quantity;
    }
    this.#persistAndNotify();
  }

  /**
   * Xóa một dòng khỏi giỏ hàng.
   * @param {number} index
   */
  removeItem(index) {
    this.setItemQuantity(index, 0);
  }

  /**
   * Làm trống giỏ hàng.
   */
  clear() {
    this.items = [];
    this.#persistAndNotify();
  }

  #persistAndNotify() {
    this.cartRepository.saveItems(this.items);
    this.eventBus.emit('cart:updated', {
      totalCount: this.totalCount,
      totalAmount: this.totalAmount,
    });
  }
}
