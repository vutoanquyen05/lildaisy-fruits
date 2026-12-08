import { ORDER_STATUS } from '../models/Order.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminOrderService — Nghiệp vụ lọc, xác nhận và hoàn tất đơn hàng trên PostgreSQL.
 */
export class AdminOrderService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminOrderRepository.js').AdminOrderRepository} deps.orderRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../../../src/core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ orderRepository, eventBus, apiClient = null }) {
    this.orderRepository = orderRepository;
    this.eventBus = eventBus;
    this.apiClient = apiClient;
  }

  listOrders({ status = 'all', query = '' } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    return this.orderRepository.findAllOrders().filter(order => {
      const matchesStatus = status === 'all' || order.status === status;
      const matchesQuery = !normalizedQuery || order.searchableText.includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }

  getStatusCounts() {
    const all = this.orderRepository.findAllOrders();
    return {
      all: all.length,
      [ORDER_STATUS.PENDING]: all.filter(o => o.status === ORDER_STATUS.PENDING).length,
      [ORDER_STATUS.APPROVED]: all.filter(o => o.status === ORDER_STATUS.APPROVED).length,
      [ORDER_STATUS.DELIVERED]: all.filter(o => o.status === ORDER_STATUS.DELIVERED).length,
    };
  }

  getOrderById(orderId) {
    return this.orderRepository.findOrderById(orderId);
  }

  async confirmOrder(orderId, { estimatedDelivery, adminNote = '' }) {
    const existing = this.orderRepository.findOrderById(orderId);
    if (!existing) {
      return { ok: false, errorMessage: 'Không tìm thấy đơn hàng.' };
    }

    const cleanEstimate = String(estimatedDelivery || '').trim();
    if (!cleanEstimate) {
      return { ok: false, errorMessage: 'Vui lòng nhập thời gian giao dự kiến.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/admin/orders/${encodeURIComponent(orderId)}/confirm`,
          {
            method: 'PATCH',
            body: {
              estimatedDelivery: cleanEstimate,
              adminNote: String(adminNote || '').trim(),
            },
          }
        );
        if (!ok) {
          return { ok: false, errorMessage: data.errorMessage || 'Không thể xác nhận đơn.' };
        }
        if (Array.isArray(data.orders)) {
          this.orderRepository.saveAll(data.orders);
        }
        this.eventBus.emit('orders:changed', { orderId, status: ORDER_STATUS.APPROVED });
        return { ok: true, order: this.orderRepository.findOrderById(orderId) };
      } catch {
        // fallback
      }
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

  async markDelivered(orderId) {
    const existing = this.orderRepository.findOrderById(orderId);
    if (!existing) {
      return { ok: false, errorMessage: 'Không tìm thấy đơn hàng.' };
    }
    if (existing.status !== ORDER_STATUS.APPROVED) {
      return { ok: false, errorMessage: 'Chỉ có thể hoàn tất giao cho đơn đã duyệt.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/admin/orders/${encodeURIComponent(orderId)}/deliver`,
          { method: 'PATCH' }
        );
        if (!ok) {
          return { ok: false, errorMessage: data.errorMessage || 'Không thể cập nhật đơn.' };
        }
        if (Array.isArray(data.orders)) {
          this.orderRepository.saveAll(data.orders);
        }
        this.eventBus.emit('orders:changed', { orderId, status: ORDER_STATUS.DELIVERED });
        return { ok: true, order: this.orderRepository.findOrderById(orderId) };
      } catch {
        // fallback
      }
    }

    const updated = { ...existing, status: ORDER_STATUS.DELIVERED };
    this.orderRepository.upsert(updated);
    this.eventBus.emit('orders:changed', { orderId, status: ORDER_STATUS.DELIVERED });
    return { ok: true, order: this.orderRepository.findOrderById(orderId) };
  }
}
