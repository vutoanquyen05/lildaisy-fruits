import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * ContactFormController — Quản lý form góp ý liên hệ.
 * Gửi góp ý thẳng vào Google Sheets qua FeedbackService (có dự phòng sao chép / SMS).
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

    this.emailInput = /** @type {HTMLInputElement} */ (this.form.elements.namedItem('email'));
    this.messageInput = /** @type {HTMLTextAreaElement} */ (this.form.elements.namedItem('message'));
    this.submitBtn = /** @type {HTMLButtonElement} */ (this.$('button[type="submit"]'));
    this.statusEl = this.$('[data-feedback-status]');
    this.copyBtn = this.$('[data-feedback-copy]');
    this.lastFormattedBody = '';

    for (const input of [this.emailInput, this.messageInput]) {
      if (!input) continue;
      this.listen(input, 'input', () => {
        input.setCustomValidity('');
        this.#clearFeedbackState();
      });
    }

    this.listen(this.form, 'submit', event => this.#handleSubmit(event));

    if (this.copyBtn) {
      this.listen(this.copyBtn, 'click', () => this.#copyFeedback());
    }
  }

  #clearFeedbackState() {
    if (this.statusEl) {
      this.statusEl.textContent = '';
      this.statusEl.classList.remove('feedback-form__status--error');
    }
    if (this.copyBtn) this.copyBtn.hidden = true;
  }

  async #handleSubmit(event) {
    event.preventDefault();
    if (this.submitBtn && this.submitBtn.disabled) return;

    this.#clearFeedbackState();
    const formData = new FormData(this.form);
    const defaultSubmitText = this.submitBtn ? this.submitBtn.textContent : 'Gửi';
    if (this.submitBtn) {
      this.submitBtn.disabled = true;
      this.submitBtn.textContent = 'Đang gửi...';
    }

    try {
      const result = await this.feedbackService.submitFeedback({
        fullName: String(formData.get('fullName') || ''),
        email: String(formData.get('email') || ''),
        message: String(formData.get('message') || ''),
      });

      if (!result.ok) {
        if (result.field === 'email' && this.emailInput) {
          this.emailInput.setCustomValidity(result.errorMessage);
          this.emailInput.reportValidity();
          return;
        }
        if (result.field === 'message' && this.messageInput) {
          this.messageInput.setCustomValidity(result.errorMessage);
          this.messageInput.reportValidity();
          return;
        }

        this.lastFormattedBody = result.formattedBody || '';
        if (this.statusEl) {
          this.statusEl.textContent = result.errorMessage;
          this.statusEl.classList.add('feedback-form__status--error');
        }
        if (this.copyBtn && this.lastFormattedBody) {
          this.copyBtn.hidden = false;
        }
        return;
      }

      if (result.mode === 'sheet') {
        this.form.reset();
        this.lastFormattedBody = '';
        if (this.statusEl) {
          this.statusEl.textContent = result.statusMessage;
        }
        this.toast.show('Đã gửi góp ý đến cửa hàng');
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
    } finally {
      if (this.submitBtn) {
        this.submitBtn.disabled = false;
        this.submitBtn.textContent = defaultSubmitText;
      }
    }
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
