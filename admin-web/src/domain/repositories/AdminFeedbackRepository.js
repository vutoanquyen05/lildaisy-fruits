import { BaseRepository } from '../../core/BaseRepository.js';
import { Feedback } from '../models/Feedback.js';

/**
 * AdminFeedbackRepository — Đọc và đồng bộ trạng thái góp ý trực tiếp với Google Sheets.
 */
export class AdminFeedbackRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {object} [options]
   * @param {string} [options.sheetUrl='']
   * @param {string} [options.storageKey='lildaisy.admin.feedback.cache.v1']
   */
  constructor(
    storage,
    { sheetUrl = '', storageKey = 'lildaisy.admin.feedback.cache.v1' } = {}
  ) {
    super(storage, storageKey, 'id');
    this.sheetUrl = String(sheetUrl || '').trim();
    this.versionKey = `${storageKey}.version`;
  }

  get isSheetConfigured() {
    return Boolean(this.sheetUrl);
  }

  /**
   * Đọc danh sách góp ý từ bộ nhớ đệm cục bộ, mới nhất lên đầu.
   * @returns {Feedback[]}
   */
  findAllFeedback() {
    return this.getAll()
      .map(raw => new Feedback(raw))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * Tìm góp ý theo ID.
   * @param {string} feedbackId
   * @returns {Feedback | null}
   */
  findFeedbackById(feedbackId) {
    const raw = this.findById(feedbackId);
    return raw ? new Feedback(raw) : null;
  }

  /**
   * Tải toàn bộ danh sách góp ý mới nhất từ Google Sheets.
   * @returns {Promise<{ items: Feedback[], changed: boolean }>}
   */
  async fetchFromSheet() {
    if (!this.isSheetConfigured) {
      throw new Error('Chưa cấu hình URL Google Sheets.');
    }

    const separator = this.sheetUrl.includes('?') ? '&' : '?';
    const hasCache = this.storage.get(this.storageKey, null) !== null;
    const cachedVersion = hasCache ? String(this.storage.get(this.versionKey, '') || '') : '';
    const versionParam = cachedVersion ? `&version=${encodeURIComponent(cachedVersion)}` : '';

    const response = await fetch(`${this.sheetUrl}${separator}t=${Date.now()}${versionParam}`, {
      method: 'GET',
    });

    const data = await this.#parseJsonResponse(response);
    if (!data.ok) {
      throw new Error(data.error || 'Apps Script chưa hỗ trợ đọc danh sách góp ý.');
    }

    if (data.unchanged === true && hasCache) {
      return { items: this.findAllFeedback(), changed: false };
    }

    if (!Array.isArray(data.items)) {
      throw new Error('Apps Script chưa hỗ trợ đọc danh sách góp ý.');
    }

    const previousSnapshot = JSON.stringify(this.getAll());
    const nextSnapshot = JSON.stringify(data.items);
    const changed = !hasCache || previousSnapshot !== nextSnapshot;

    if (changed) {
      this.saveAll(data.items);
    }
    if (data.version) {
      this.storage.set(this.versionKey, String(data.version));
    }

    return { items: this.findAllFeedback(), changed };
  }

  /**
   * Cập nhật màu xanh đánh dấu đã đọc (hoặc bỏ đánh dấu) trên Google Sheets.
   * @param {Feedback} feedback
   * @param {boolean} isRead
   * @returns {Promise<Feedback[]>}
   */
  async updateReadOnSheet(feedback, isRead) {
    return this.#postSheetAction({
      action: 'markRead',
      rowNumber: feedback.rowNumber,
      createdAt: feedback.createdAt,
      message: feedback.message,
      read: isRead,
    });
  }

  /**
   * Xóa hàng góp ý trên Google Sheets (sheet tự động đẩy các hàng sau lên).
   * @param {Feedback} feedback
   * @returns {Promise<Feedback[]>}
   */
  async deleteFromSheet(feedback) {
    return this.#postSheetAction({
      action: 'delete',
      rowNumber: feedback.rowNumber,
      createdAt: feedback.createdAt,
      message: feedback.message,
    });
  }

  async #postSheetAction(payload) {
    if (!this.isSheetConfigured) {
      throw new Error('Chưa cấu hình URL Google Sheets.');
    }

    // Dùng text/plain để trình duyệt không gửi OPTIONS preflight (Google Apps Script không hỗ trợ preflight)
    const response = await fetch(this.sheetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    const data = await this.#parseJsonResponse(response);
    if (!data.ok || !Array.isArray(data.items)) {
      throw new Error(data.error || 'Không thể cập nhật dữ liệu trên Google Sheets.');
    }

    this.saveAll(data.items);
    if (data.version) {
      this.storage.set(this.versionKey, String(data.version));
    }
    return this.findAllFeedback();
  }

  async #parseJsonResponse(response) {
    if (!response.ok) {
      throw new Error(`Máy chủ phản hồi lỗi (${response.status}).`);
    }
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(
        'Apps Script chưa trả về JSON hợp lệ. Hãy cập nhật mã appscripts/feedback-to-sheets.gs và triển khai phiên bản mới.'
      );
    }
  }
}
