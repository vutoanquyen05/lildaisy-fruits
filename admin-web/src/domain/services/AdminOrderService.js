import { ORDER_STATUS } from '../models/Order.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminOrderService — Nghiệp vụ lọc và xác nhận đơn hàng.
 */
export class AdminOrderService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminOrderRepository.js').AdminOrderRepository} deps.orderRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ orderRepository, eventBus }) {
    this.orderRepository = orderRepository;
    this.eventBus = eventBus;
  }

  /**
   * Lọc danh sách đơn hàng theo trạng thái và từ khóa.
   * @param {object} [criteria]
   * @param {string} [criteria.status='all']
   * @param {string} [criteria.query='']
   */
  listOrders({ status = 'all', query = '' } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    return this.orderRepository.findAllOrders().filter(order => {
      const matchesStatus = status === 'all' || order.status === status;
      const matchesQuery = !normalizedQuery || order.searchableText.includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }

  /**
   * Đếm số lượng đơn theo từng trạng thái cho chip lọc.
   */
  getStatusCounts() {
    const all = this.orderRepository.findAllOrders();
    return {
      all: all.length,
      [ORDER_STATUS.PENDING]: all.filter(o => o.status === ORDER_STATUS.PENDING).length,
      [ORDER_STATUS.APPROVED]: all.filter(o => o.status === ORDER_STATUS.APPROVED).length,
      [ORDER_STATUS.DELIVERED]: all.filter(o => o.status === ORDER_STATUS.DELIVERED).length,
    };
  }

  /**
   * @param {string} orderId
   */
  getOrderById(orderId) {
    return this.orderRepository.findOrderById(orderId);
  }

  /**
   * Xác nhận đơn hàng kèm thời gian giao dự kiến và ghi chú của cửa hàng.
   * @param {string} orderId
   * @param {object} payload
   * @param {string} payload.estimatedDelivery
   * @param {string} [payload.adminNote='']
   */
  confirmOrder(orderId, { estimatedDelivery, adminNote = '' }) {
    const existing = this.orderRepository.findOrderById(orderId);
    if (!existing) {
      return { ok: false, errorMessage: 'Không tìm thấy đơn hàng.' };
    }

    const cleanEstimate = String(estimatedDelivery || '').trim();
    if (!cleanEstimate) {
      return { ok: false, errorMessage: 'Vui lòng nhập thời gian giao dự kiến.' };
    }

    const updated = {
      ...existing,
      status: ORDER_STATUS.APPROVED,
      estimatedDelivery: cleanEstimate,
      adminNote: String(adminNote || '').trim(),
    };
    this.orderRepository.upsert(updated);
    this.eventBus.emit('orders:changed', { orderId, status: ORDER_STATUS.APPROVED });
    return { ok: true, order: this.orderRepository.findOrderById(orderId) };
  }

  /**
   * Chuyển đơn hàng Đã duyệt sang trạng thái Đã giao thành công.
   * @param {string} orderId
   */
  markDelivered(orderId) {
    const existing = this.orderRepository.findOrderById(orderId);
    if (!existing) {
      return { ok: false, errorMessage: 'Không tìm thấy đơn hàng.' };
    }
    if (existing.status !== ORDER_STATUS.APPROVED) {
      return { ok: false, errorMessage: 'Chỉ có thể hoàn tất giao cho đơn đã duyệt.' };
    }

    const updated = {
      ...existing,
      status: ORDER_STATUS.DELIVERED,
    };
    this.orderRepository.upsert(updated);
    this.eventBus.emit('orders:changed', { orderId, status: ORDER_STATUS.DELIVERED });
    return { ok: true, order: this.orderRepository.findOrderById(orderId) };
  }
}
