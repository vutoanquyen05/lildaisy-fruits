/**
 * FeedbackService — Xử lý kiểm tra hợp lệ và đóng gói nội dung góp ý liên hệ.
 */
export class FeedbackService {
  /**
   * @param {object} contactConfig
   * @param {string} contactConfig.smsPhone
   * @param {string} contactConfig.phoneDisplay
   */
  constructor({ smsPhone, phoneDisplay }) {
    this.smsPhone = smsPhone;
    this.phoneDisplay = phoneDisplay;
  }

  /**
   * Chuẩn hóa và tạo liên kết gửi góp ý.
   * @param {object} payload
   * @param {string} payload.fullName
   * @param {string} payload.email
   * @param {string} payload.message
   */
  prepareFeedback({ fullName, email, message }) {
    const cleanName = String(fullName || '').trim();
    const cleanEmail = String(email || '').trim();
    const cleanMessage = String(message || '').trim();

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
      formattedBody,
      smsHref,
      statusMessage: `Nếu thiết bị chưa có ứng dụng SMS, bạn có thể sao chép góp ý và nhắn đến ${this.phoneDisplay}.`,
    };
  }
}
