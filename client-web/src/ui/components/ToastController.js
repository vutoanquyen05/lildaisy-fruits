import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * ToastController — Hiển thị thông báo trạng thái ngắn gọn không gây gián đoạn.
 */
export class ToastController extends BaseComponent {
  /**
   * @param {HTMLElement} toastElement
   * @param {number} [durationMs=2500]
   */
  constructor(toastElement, durationMs = 2500) {
    super(toastElement);
    this.durationMs = durationMs;
    this.timerId = null;
  }

  /**
   * @param {string} message
   */
  show(message) {
    clearTimeout(this.timerId);
    this.root.textContent = message;
    this.root.classList.add('toast--visible');

    this.timerId = window.setTimeout(() => {
      this.root.classList.remove('toast--visible');
      this.root.textContent = '';
    }, this.durationMs);
  }
}
