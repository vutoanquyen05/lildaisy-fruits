import { formatDateTime, normalizeSearchText } from '../../utils/formatters.js';

export const FEEDBACK_STATUS = Object.freeze({
  UNREAD: 'unread',
  READ: 'read',
});

export const FEEDBACK_STATUS_LABELS = Object.freeze({
  [FEEDBACK_STATUS.UNREAD]: 'Chưa đọc',
  [FEEDBACK_STATUS.READ]: 'Đã đọc',
});

/**
 * Feedback — Thực thể góp ý của khách hàng đồng bộ với Google Sheets.
 */
export class Feedback {
  /**
   * @param {object} props
   * @param {string} props.id
   * @param {number | null} [props.rowNumber=null]
   * @param {string} [props.fullName='Khách ghé thăm']
   * @param {string} [props.email='']
   * @param {string} props.message
   * @param {string} [props.status=FEEDBACK_STATUS.UNREAD]
   * @param {number} [props.createdAt=Date.now()]
   */
  constructor({
    id,
    rowNumber = null,
    fullName = 'Khách ghé thăm',
    email = '',
    message = '',
    status = FEEDBACK_STATUS.UNREAD,
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.rowNumber = rowNumber ? Number(rowNumber) : null;
    this.fullName = String(fullName || '').trim() || 'Khách ghé thăm';
    this.email = String(email || '').trim();
    this.message = String(message || '').trim();
    this.status = status === FEEDBACK_STATUS.READ ? FEEDBACK_STATUS.READ : FEEDBACK_STATUS.UNREAD;
    this.createdAt = Number(createdAt) || Date.now();
  }

  get isRead() {
    return this.status === FEEDBACK_STATUS.READ;
  }

  get statusLabel() {
    return FEEDBACK_STATUS_LABELS[this.status];
  }

  get formattedDate() {
    return formatDateTime(this.createdAt);
  }

  get searchableText() {
    return normalizeSearchText([this.fullName, this.email, this.message].join(' '));
  }
}
