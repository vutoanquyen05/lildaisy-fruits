import { formatCurrency, formatDateTime } from '../../utils/formatters.js';

export const ORDER_STATUS = Object.freeze({
  DELIVERED: 'delivered',
  PENDING: 'pending',
  APPROVED: 'approved',
});

export const ORDER_FILTER_TABS = Object.freeze({
  DELIVERED: 'delivered',
  STATUS: 'status',
});

export const ORDER_STATUS_LABELS = Object.freeze({
  [ORDER_STATUS.DELIVERED]: 'Đã giao thành công',
  [ORDER_STATUS.PENDING]: 'Đang chờ duyệt',
  [ORDER_STATUS.APPROVED]: 'Đã duyệt',
});

export const ORDER_EMPTY_MESSAGES = Object.freeze({
  [ORDER_STATUS.DELIVERED]: 'Bạn chưa có đơn hàng đã giao thành công.',
  [ORDER_STATUS.PENDING]: 'Bạn chưa có đơn hàng đang chờ duyệt.',
  [ORDER_STATUS.APPROVED]: 'Bạn chưa có đơn hàng đã duyệt.',
  [ORDER_FILTER_TABS.STATUS]: 'Bạn chưa có đơn hàng nào đang chờ duyệt hoặc đã duyệt.',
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
   * @param {string} [props.recipientName='']
   * @param {string} [props.recipientPhone='']
   * @param {string} [props.shippingAddress='']
   * @param {string} [props.estimatedDelivery='']
   * @param {string[]} props.lines
   * @param {number} props.totalAmount
   * @param {string} [props.status=ORDER_STATUS.PENDING]
   * @param {number} [props.createdAt=Date.now()]
   */
  constructor({
    id,
    customerName = '',
    phone,
    recipientName = '',
    recipientPhone = '',
    shippingAddress = '',
    estimatedDelivery = '',
    lines,
    totalAmount,
    status = ORDER_STATUS.PENDING,
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.customerName = customerName;
    this.phone = phone;
    this.recipientName = recipientName;
    this.recipientPhone = recipientPhone;
    this.shippingAddress = shippingAddress;
    this.estimatedDelivery = String(estimatedDelivery || '').trim();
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
    return formatDateTime(this.createdAt);
  }

  get formattedEstimatedDelivery() {
    if (this.status !== ORDER_STATUS.APPROVED) return '';
    return this.estimatedDelivery
      ? `Thời gian dự kiến giao: ${this.estimatedDelivery}`
      : 'Thời gian dự kiến giao: Đang cập nhật';
  }

  get formattedTotalLabel() {
    return `Tạm tính: ${formatCurrency(this.totalAmount)}`;
  }

  get contactSummary() {
    const name = this.recipientName || this.customerName;
    const phone = this.recipientPhone || this.phone;
    return [name, phone].filter(Boolean).join(' · ');
  }

  get shippingSummary() {
    return [this.contactSummary, this.shippingAddress].filter(Boolean).join(' — ');
  }
}
