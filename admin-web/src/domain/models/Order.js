import { formatCurrency, formatDateTime, normalizeSearchText } from '../../utils/formatters.js';

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  DELIVERED: 'delivered',
});

export const ORDER_STATUS_LABELS = Object.freeze({
  [ORDER_STATUS.PENDING]: 'Đang chờ duyệt',
  [ORDER_STATUS.APPROVED]: 'Đã duyệt',
  [ORDER_STATUS.DELIVERED]: 'Đã giao thành công',
});

/**
 * Order — Thực thể đơn hàng dùng cho trang quản lý.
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
   * @param {string} [props.address='']
   * @param {string[]} props.lines
   * @param {number} props.totalAmount
   * @param {string} [props.note='']
   * @param {string} [props.estimatedDelivery='']
   * @param {string} [props.adminNote='']
   * @param {string} [props.status=ORDER_STATUS.PENDING]
   * @param {number} [props.createdAt=Date.now()]
   */
  constructor({
    id,
    customerName = '',
    phone = '',
    recipientName = '',
    recipientPhone = '',
    shippingAddress = '',
    address = '',
    lines = [],
    totalAmount = 0,
    note = '',
    estimatedDelivery = '',
    adminNote = '',
    status = ORDER_STATUS.PENDING,
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.customerName = customerName;
    this.phone = phone;
    this.recipientName = String(recipientName || customerName || '').trim();
    this.recipientPhone = String(recipientPhone || phone || '').trim();
    this.address = String(address || shippingAddress || '').trim();
    this.lines = [...lines];
    this.totalAmount = Number(totalAmount) || 0;
    this.note = note;
    this.estimatedDelivery = String(estimatedDelivery || '').trim();
    this.adminNote = String(adminNote || '').trim();
    this.status = status;
    this.createdAt = createdAt;
  }

  get recipientSummary() {
    if (this.recipientName && this.recipientPhone) {
      return `${this.recipientName} (${this.recipientPhone})`;
    }
    return this.recipientName || this.recipientPhone || '—';
  }

  get shortCode() {
    return `#${this.id.slice(0, 8).toUpperCase()}`;
  }

  get statusLabel() {
    return ORDER_STATUS_LABELS[this.status] || this.status;
  }

  get formattedDate() {
    return formatDateTime(this.createdAt);
  }

  get formattedTotal() {
    return formatCurrency(this.totalAmount);
  }

  get itemsSummary() {
    if (this.lines.length === 0) return 'Chưa có sản phẩm';
    if (this.lines.length === 1) return this.lines[0];
    return `${this.lines[0]} (+${this.lines.length - 1} món)`;
  }

  get searchableText() {
    return normalizeSearchText(
      [
        this.shortCode,
        this.customerName,
        this.phone,
        this.recipientName,
        this.recipientPhone,
        this.address,
        ...this.lines,
      ].join(' ')
    );
  }
}
