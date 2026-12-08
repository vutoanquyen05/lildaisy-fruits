import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';

/**
 * ModalController — Quản lý hộp thoại <dialog> dùng chung cho các panel quản lý.
 */
export class ModalController extends BaseComponent {
  /**
   * @param {HTMLDialogElement} dialogElement
   */
  constructor(dialogElement) {
    super(dialogElement);
    this.dialog = dialogElement;
    this.closeBtn = this.$('[data-modal-close]');
    this.bodyEl = this.$('[data-modal-body]');

    if (this.closeBtn) {
      this.listen(this.closeBtn, 'click', () => this.close());
    }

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
  }

  /**
   * Đổ nội dung mới và mở hộp thoại.
   * @param {string} title
   * @param {Array<Node | string>} bodyNodes
   * @param {'default' | 'wide'} [size='default']
   */
  openWith(title, bodyNodes, size = 'default') {
    const heading = createElement('h2', {
      className: 'modal__title',
      text: title,
      attrs: { id: 'admin-modal-title' },
    });
    this.bodyEl.replaceChildren(heading, ...bodyNodes);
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
}
