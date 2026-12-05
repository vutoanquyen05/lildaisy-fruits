import { formatCurrency, formatDateTime } from '../../utils/formatters.js';

export const ORDER_STATUS = Object.freeze({
  DELIVERED: 'delivered',
  PENDING: 'pending',
  SHIPPING: 'shipping',
});

export const ORDER_STATUS_LABELS = Object.freeze({
  [ORDER_STATUS.DELIVERED]: 'Đã giao thành công',
  [ORDER_STATUS.PENDING]: 'Đang đợi duyệt',
  [ORDER_STATUS.SHIPPING]: 'Đang giao hàng',
});

export const ORDER_EMPTY_MESSAGES = Object.freeze({
  [ORDER_STATUS.DELIVERED]: 'Bạn chưa có đơn hàng đã giao thành công.',
  [ORDER_STATUS.PENDING]: 'Bạn chưa có đơn hàng đang đợi duyệt.',
  [ORDER_STATUS.SHIPPING]: 'Bạn chưa có đơn hàng đang giao.',
});

/**
 * Order — Thực thể đơn hàng lưu bản chụp (snapshot) các dòng sản phẩm tại thời điểm đặt.
 */
export class Order {
  /**
   * @param {object} props
   * @param {string} props.id
   * @param {string} props.customerName
   * @param {string} props.phone
   * @param {string[]} props.lines
   * @param {number} props.totalAmount
   * @param {string} [props.status=ORDER_STATUS.PENDING]
   * @param {number} [props.createdAt=Date.now()]
   */
  constructor({
    id,
    customerName = '',
    phone,
    lines,
    totalAmount,
    status = ORDER_STATUS.PENDING,
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.customerName = customerName;
    this.phone = phone;
    this.lines = [...lines];
    this.totalAmount = totalAmount;
    this.status = status;
    this.createdAt = createdAt;
  }

  get shortCode() {
    return `#${this.id.slice(0, 8).toUpperCase()}`;
  }

  get statusLabel() {
    return ORDER_STATUS_LABELS[this.status] || this.status;
  }

  get formattedMeta() {
    return `${formatDateTime(this.createdAt)} · ${this.statusLabel}`;
  }

  get formattedTotalLabel() {
    return `Tạm tính: ${formatCurrency(this.totalAmount)}`;
  }

  get contactSummary() {
    return [this.customerName, this.phone].filter(Boolean).join(' · ');
  }
}
