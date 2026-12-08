import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * ModalController — Quản lý hộp thoại <dialog> chuẩn A11y (kế thừa BaseComponent).
 * Hỗ trợ mở/đóng, click ra ngoài vùng nền mờ (backdrop) để đóng, và tùy chỉnh kích thước.
 */
export class ModalController extends BaseComponent {
  /**
   * @param {HTMLDialogElement} dialogElement
   * @param {object} [options]
   * @param {() => void} [options.onClose]
   */
  constructor(dialogElement, { onClose } = {}) {
    super(dialogElement);
    this.dialog = dialogElement;
    this.closeBtn = this.$('[data-modal-close]');

    if (this.closeBtn) {
      this.listen(this.closeBtn, 'click', () => this.close());
    }

    // Hỗ trợ click vào vùng nền mờ (backdrop) ngoài hộp thoại để đóng tự nhiên
    this.listen(this.dialog, 'click', event => {
      if (event.target !== this.dialog) return;
      const rect = this.dialog.getBoundingClientRect();
      const clickedInside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!clickedInside) {
        this.close();
      }
    });

    if (onClose) {
      this.listen(this.dialog, 'close', onClose);
    }
  }

  /**
   * Mở hộp thoại và đưa cuộn về đầu trang.
   * @param {'default' | 'narrow' | 'wide'} [size='default']
   */
  open(size = 'default') {
    this.dialog.classList.toggle('modal--narrow', size === 'narrow');
    this.dialog.classList.toggle('modal--wide', size === 'wide');
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
    this.dialog.scrollTop = 0;
  }

  close() {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  get isOpen() {
    return this.dialog.open;
  }
}
