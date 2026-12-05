/**
 * CartItem — Thực thể đại diện cho một dòng sản phẩm trong giỏ hàng
 * kèm lời chúc / ghi chú riêng biệt.
 */
export class CartItem {
  /**
   * @param {object} props
   * @param {number} props.productId
   * @param {string} [props.note='']
   * @param {number} [props.quantity=1]
   */
  constructor({ productId, note = '', quantity = 1 }) {
    this.productId = productId;
    this.note = String(note).trim();
    this.quantity = quantity;
  }

  /**
   * Hai dòng giỏ hàng được gộp chung khi trùng cả mã sản phẩm lẫn nội dung ghi chú.
   * @param {number} productId
   * @param {string} note
   * @returns {boolean}
   */
  matches(productId, note) {
    return this.productId === productId && this.note === String(note).trim();
  }

  /**
   * Chuyển đổi sang plain object để lưu trữ JSON.
   */
  toJSON() {
    return {
      id: this.productId,
      note: this.note,
      qty: this.quantity,
    };
  }

  /**
   * Khôi phục từ dữ liệu lưu trữ (tương thích ngược với định dạng cũ {id, note, qty}).
   * @param {Record<string, any>} raw
   * @returns {CartItem | null}
   */
  static fromJSON(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const productId = Number(raw.productId ?? raw.id);
    const quantity = Number(raw.quantity ?? raw.qty);
    const note = typeof raw.note === 'string' ? raw.note : '';

    if (!Number.isSafeInteger(productId) || !Number.isSafeInteger(quantity) || quantity <= 0) {
      return null;
    }
    return new CartItem({ productId, note, quantity });
  }
}
