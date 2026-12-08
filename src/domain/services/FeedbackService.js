/**
 * FeedbackService — Kiểm tra hợp lệ và gửi góp ý vào Google Sheets
 * (hoặc dự phòng mở SMS / sao chép khi chưa cấu hình URL Google Apps Script).
 */
export class FeedbackService {
  /**
   * @param {object} contactConfig
   * @param {string} contactConfig.smsPhone
   * @param {string} contactConfig.phoneDisplay
   * @param {string} [contactConfig.feedbackSheetUrl='']
   * @param {import('../../core/ApiClient.js').ApiClient | null} [contactConfig.apiClient=null]
   */
  constructor({ smsPhone, phoneDisplay, feedbackSheetUrl = '', apiClient = null }) {
    this.smsPhone = smsPhone;
    this.phoneDisplay = phoneDisplay;
    this.feedbackSheetUrl = String(feedbackSheetUrl || '').trim();
    this.apiClient = apiClient;
  }

  /**
   * Chuẩn hóa và tạo liên kết gửi góp ý dự phòng.
   * @param {object} payload
   * @param {string} payload.fullName
   * @param {string} payload.email
   * @param {string} payload.message
   */
  prepareFeedback({ fullName, email, message }) {
    const cleanName = String(fullName || '').trim();
    const cleanEmail = String(email || '').trim();
    const cleanMessage = String(message || '').trim();

    if (!cleanEmail) {
      return {
        ok: false,
        field: 'email',
        errorMessage: 'Bạn hãy nhập email để cửa hàng phản hồi.',
      };
    }

    if (!cleanMessage) {
      return {
        ok: false,
        field: 'message',
        errorMessage: 'Bạn hãy nhập nội dung góp ý.',
      };
    }

    const lines = [`Email: ${cleanEmail}`, cleanMessage];
    if (cleanName) {
      lines.unshift(`Họ và tên: ${cleanName}`);
    }
    const formattedBody = lines.join('\n');
    const smsHref = `sms:${this.smsPhone}?body=${encodeURIComponent(formattedBody)}`;

    return {
      ok: true,
      payload: {
        fullName: cleanName,
        email: cleanEmail,
        message: cleanMessage,
      },
      formattedBody,
      smsHref,
      statusMessage: `Nếu thiết bị chưa có ứng dụng SMS, bạn có thể sao chép góp ý và nhắn đến ${this.phoneDisplay}.`,
    };
  }

  /**
   * Gửi góp ý tới Google Apps Script Web App để ghi vào Google Sheets;
   * tự động chuyển sang cơ chế dự phòng nếu chưa cấu hình webhook URL.
   * @param {object} input
   * @param {string} input.fullName
   * @param {string} input.email
   * @param {string} input.message
   */
  async submitFeedback(input) {
    const prepared = this.prepareFeedback(input);
    if (!prepared.ok) {
      return prepared;
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/feedbacks', {
          method: 'POST',
          body: prepared.payload,
        });
        if (ok) {
          return {
            ok: true,
            mode: 'sheet',
            statusMessage: data.statusMessage || 'Cảm ơn bạn! Góp ý của bạn đã được ghi nhận.',
          };
        }
      } catch {
        // Nếu Backend tạm dừng, chuyển tiếp sang Google Sheets trực tiếp bên dưới
      }
    }

    if (!this.feedbackSheetUrl) {
      return {
        ok: true,
        mode: 'fallback',
        formattedBody: prepared.formattedBody,
        smsHref: prepared.smsHref,
        statusMessage: prepared.statusMessage,
      };
    }

    try {
      // Dùng text/plain để tránh preflight OPTIONS mà Google Apps Script không hỗ trợ
      const response = await fetch(this.feedbackSheetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(prepared.payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!data || data.ok !== true) {
        throw new Error(data?.error || 'Google Sheets rejected submission');
      }

      return {
        ok: true,
        mode: 'sheet',
        statusMessage: 'Cảm ơn bạn! Góp ý của bạn đã được ghi nhận.',
      };
    } catch {
      return {
        ok: false,
        field: 'network',
        formattedBody: prepared.formattedBody,
        smsHref: prepared.smsHref,
        errorMessage: `Chưa thể gửi tự động vào bảng tổng hợp. Bạn có thể bấm "Sao chép nội dung" và nhắn tới ${this.phoneDisplay}.`,
      };
    }
  }
}
