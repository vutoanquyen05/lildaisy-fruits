/**
 * BaseComponent — Lớp cơ sở cho mọi UI Controller / View.
 * Cung cấp truy vấn DOM theo phạm vi (scoped query) và tự động quản lý/dọn dẹp sự kiện.
 */
export class BaseComponent {
  /**
   * @param {HTMLElement | Document} root
   */
  constructor(root) {
    if (!root) {
      throw new Error(`${this.constructor.name}: Phần tử gốc (root) không tồn tại.`);
    }
    this.root = root;
    /** @type {Array<() => void>} */
    this.cleanups = [];
  }

  /**
   * Truy vấn một phần tử con trong phạm vi component.
   * @template {Element} T
   * @param {string} selector
   * @returns {T | null}
   */
  $(selector) {
    return this.root.querySelector(selector);
  }

  /**
   * Truy vấn danh sách phần tử con trong phạm vi component.
   * @template {Element} T
   * @param {string} selector
   * @returns {T[]}
   */
  $$(selector) {
    return Array.from(this.root.querySelectorAll(selector));
  }

  /**
   * Gắn sự kiện và lưu hàm dọn dẹp tự động khi hủy component.
   * @param {EventTarget} target
   * @param {string} type
   * @param {EventListenerOrEventListenerObject} listener
   * @param {boolean | AddEventListenerOptions} [options]
   */
  listen(target, type, listener, options) {
    target.addEventListener(type, listener, options);
    this.cleanups.push(() => target.removeEventListener(type, listener, options));
  }

  /**
   * Lưu thêm hàm hủy (ví dụ unsubscribe từ EventBus).
   * @param {() => void} fn
   */
  registerCleanup(fn) {
    this.cleanups.push(fn);
  }

  /**
   * Dọn dẹp toàn bộ listener đã đăng ký.
   */
  destroy() {
    while (this.cleanups.length > 0) {
      const cleanup = this.cleanups.pop();
      cleanup();
    }
  }
}
