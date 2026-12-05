/**
 * EventBus — Kênh giao tiếp sự kiện trung gian (Observer Pattern).
 * Giúp tách rời (decouple) các Service và UI Controller thay vì gắn chặt vào nhau.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Đăng ký lắng nghe một sự kiện.
   * @param {string} eventName
   * @param {(payload?: any) => void} handler
   * @returns {() => void} Hàm hủy đăng ký (unsubscribe)
   */
  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  /**
   * Hủy đăng ký lắng nghe sự kiện.
   * @param {string} eventName
   * @param {Function} handler
   */
  off(eventName, handler) {
    const group = this.listeners.get(eventName);
    if (group) {
      group.delete(handler);
    }
  }

  /**
   * Phát sự kiện tới tất cả listener đã đăng ký.
   * @param {string} eventName
   * @param {any} [payload]
   */
  emit(eventName, payload) {
    const group = this.listeners.get(eventName);
    if (!group) return;
    for (const handler of [...group]) {
      handler(payload);
    }
  }
}
