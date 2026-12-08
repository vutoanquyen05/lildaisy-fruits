import { FEEDBACK_STATUS } from '../models/Feedback.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminFeedbackService — Nghiệp vụ đồng bộ, lọc, đánh dấu đã đọc và xóa góp ý trên Google Sheets.
 */
export class AdminFeedbackService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminFeedbackRepository.js').AdminFeedbackRepository} deps.feedbackRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ feedbackRepository, eventBus }) {
    this.feedbackRepository = feedbackRepository;
    this.eventBus = eventBus;
  }

  /**
   * @param {object} [criteria]
   * @param {string} [criteria.status='all']
   * @param {string} [criteria.query='']
   */
  listFeedback({ status = 'all', query = '' } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    return this.feedbackRepository.findAllFeedback().filter(item => {
      const matchesStatus = status === 'all' || item.status === status;
      const matchesQuery = !normalizedQuery || item.searchableText.includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }

  getStatusCounts() {
    const all = this.feedbackRepository.findAllFeedback();
    return {
      all: all.length,
      [FEEDBACK_STATUS.UNREAD]: all.filter(f => f.status === FEEDBACK_STATUS.UNREAD).length,
      [FEEDBACK_STATUS.READ]: all.filter(f => f.status === FEEDBACK_STATUS.READ).length,
    };
  }

  /**
   * Tải danh sách góp ý mới nhất từ Google Sheets.
   */
  async syncFromSheet() {
    try {
      const { changed } = await this.feedbackRepository.fetchFromSheet();
      if (changed) {
        this.eventBus.emit('feedback:changed');
      }
      return { ok: true, changed };
    } catch (error) {
      return {
        ok: false,
        changed: false,
        errorMessage: error instanceof Error ? error.message : 'Không thể tải dữ liệu Google Sheets.',
      };
    }
  }

  /**
   * Đổi trạng thái Đã đọc / Chưa đọc và tô màu xanh (hoặc bỏ màu) hàng tương ứng trên Google Sheets.
   * @param {string} feedbackId
   */
  async toggleReadStatus(feedbackId) {
    const item = this.feedbackRepository.findFeedbackById(feedbackId);
    if (!item) {
      return { ok: false, errorMessage: 'Không tìm thấy góp ý.' };
    }

    const nextIsRead = item.status !== FEEDBACK_STATUS.READ;
    try {
      await this.feedbackRepository.updateReadOnSheet(item, nextIsRead);
      this.eventBus.emit('feedback:changed');
      return {
        ok: true,
        nextStatus: nextIsRead ? FEEDBACK_STATUS.READ : FEEDBACK_STATUS.UNREAD,
      };
    } catch (error) {
      return {
        ok: false,
        errorMessage: error instanceof Error ? error.message : 'Không thể cập nhật trạng thái trên Google Sheets.',
      };
    }
  }

  /**
   * Xóa góp ý khỏi Google Sheets và tự động đẩy các hàng bên dưới lên.
   * @param {string} feedbackId
   */
  async deleteFeedback(feedbackId) {
    const item = this.feedbackRepository.findFeedbackById(feedbackId);
    if (!item) {
      return { ok: false, errorMessage: 'Không tìm thấy góp ý.' };
    }

    try {
      await this.feedbackRepository.deleteFromSheet(item);
      this.eventBus.emit('feedback:changed');
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        errorMessage: error instanceof Error ? error.message : 'Không thể xóa góp ý trên Google Sheets.',
      };
    }
  }
}
