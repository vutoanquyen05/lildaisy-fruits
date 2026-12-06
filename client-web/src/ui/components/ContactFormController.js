import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * ContactFormController — Quản lý form góp ý liên hệ.
 * Tối ưu trải nghiệm trên cả điện thoại (mở SMS) lẫn máy tính (hỗ trợ sao chép nhanh).
 */
export class ContactFormController extends BaseComponent {
  /**
   * @param {HTMLFormElement} formElement
   * @param {object} deps
   * @param {import('../../domain/services/FeedbackService.js').FeedbackService} deps.feedbackService
   * @param {import('./ToastController.js').ToastController} deps.toast
   */
  constructor(formElement, { feedbackService, toast }) {
    super(formElement);
    this.form = formElement;
    this.feedbackService = feedbackService;
    this.toast = toast;

    this.messageInput = /** @type {HTMLTextAreaElement} */ (this.form.elements.namedItem('message'));
    this.statusEl = this.$('[data-feedback-status]');
    this.copyBtn = this.$('[data-feedback-copy]');
    this.lastFormattedBody = '';

    this.listen(this.messageInput, 'input', () => {
      this.messageInput.setCustomValidity('');
      if (this.statusEl) this.statusEl.textContent = '';
      if (this.copyBtn) this.copyBtn.hidden = true;
    });

    this.listen(this.form, 'submit', event => this.#handleSubmit(event));

    if (this.copyBtn) {
      this.listen(this.copyBtn, 'click', () => this.#copyFeedback());
    }
  }

  #handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(this.form);
    const result = this.feedbackService.prepareFeedback({
      fullName: String(formData.get('fullName') || ''),
      email: String(formData.get('email') || ''),
      message: String(formData.get('message') || ''),
    });

    if (!result.ok) {
      this.messageInput.setCustomValidity(result.errorMessage);
      this.messageInput.reportValidity();
      return;
    }

    this.lastFormattedBody = result.formattedBody;
    if (this.statusEl) {
      this.statusEl.textContent = result.statusMessage;
    }
    if (this.copyBtn) {
      this.copyBtn.hidden = false;
    }

    window.location.href = result.smsHref;
  }

  async #copyFeedback() {
    if (!this.lastFormattedBody || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(this.lastFormattedBody);
      this.toast.show('Đã sao chép nội dung góp ý');
    } catch {
      this.toast.show('Không thể tự động sao chép, vui lòng chọn văn bản thủ công.');
    }
  }
}
