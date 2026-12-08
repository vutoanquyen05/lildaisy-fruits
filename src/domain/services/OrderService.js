import { Order, ORDER_FILTER_TABS, ORDER_STATUS } from '../models/Order.js';
import { formatCurrency } from '../../utils/formatters.js';

/**
 * OrderService — Điều phối nghiệp vụ tạo đơn hàng từ giỏ hàng và đồng bộ đơn hàng với PostgreSQL.
 */
export class OrderService {
  /**
   * @param {object} deps
   * @param {import('../repositories/OrderRepository.js').OrderRepository} deps.orderRepository
   * @param {import('./CartService.js').CartService} deps.cartService
   * @param {import('./AuthService.js').AuthService} deps.authService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ orderRepository, cartService, authService, eventBus, apiClient = null }) {
    this.orderRepository = orderRepository;
    this.cartService = cartService;
    this.authService = authService;
    this.eventBus = eventBus;
    this.apiClient = apiClient;

    this.eventBus.on('auth:profile-updated', ({ previousPhone, user }) => {
      if (!user) return;
      const all = this.orderRepository.getAll();
      let changed = false;
      const updated = all.map(order => {
        if (order.phone === previousPhone) {
          changed = true;
          return { ...order, phone: user.phone, customerName: user.name };
        }
        return order;
      });
      if (changed) {
        this.orderRepository.saveAll(updated);
      }
    });
  }

  canCheckout() {
    if (!this.authService.currentUser) {
      return { ok: false, reason: 'unauthenticated' };
    }
    if (this.cartService.isEmpty) {
      return { ok: false, reason: 'empty_cart' };
    }
    return { ok: true };
  }

  /**
   * Tải mới danh sách đơn hàng của khách hàng hiện tại từ PostgreSQL.
   */
  async refreshCurrentUserOrders() {
    if (!this.apiClient || !this.authService.currentUser) return;
    try {
      const { ok, data } = await this.apiClient.request('/api/orders/my');
      if (ok && Array.isArray(data.orders)) {
        this.orderRepository.saveAll(data.orders);
        this.eventBus.emit('orders:changed');
      }
    } catch {
      // Bỏ qua khi ngoại tuyến
    }
  }

  async placeOrderFromCart({ address = null } = {}) {
    const check = this.canCheckout();
    if (!check.ok) return check;
    if (!address) {
      return { ok: false, reason: 'missing_address' };
    }

    const detailedItems = this.cartService.getDetailedItems();

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/orders', {
          method: 'POST',
          body: {
            addressId: address.id,
            address: {
              contactName: address.contactName,
              contactPhone: address.contactPhone,
              provinceCity: address.provinceCity,
              detailAddress: address.detailAddress,
              fullAddress: address.fullAddress,
            },
            items: detailedItems.map(({ product, quantity, note }) => ({
              productId: product.id,
              quantity,
              note,
            })),
          },
        });

        if (!ok) {
          return { ok: false, reason: data.reason || 'empty_cart' };
        }

        if (Array.isArray(data.orders)) {
          this.orderRepository.saveAll(data.orders);
        }
        const order = new Order(data.order);
        this.cartService.clear();
        this.eventBus.emit('order:placed', { order });
        this.eventBus.emit('orders:changed', { order });
        return { ok: true, order };
      } catch {
        // Rơi xuống lưu tạm cục bộ nếu Backend chưa khởi chạy
      }
    }

    const user = this.authService.currentUser;
    const lines = detailedItems.map(({ product, quantity, note, lineTotal }) => {
      const base = `${product.title} × ${quantity} · ${formatCurrency(lineTotal)}`;
      return note ? `${base} — ${note}` : base;
    });

    const order = new Order({
      id: crypto.randomUUID(),
      customerName: user.name,
      phone: user.phone,
      recipientName: address.contactName,
      recipientPhone: address.contactPhone,
      shippingAddress: address.fullAddress,
      lines,
      totalAmount: this.cartService.totalAmount,
      status: ORDER_STATUS.PENDING,
      createdAt: Date.now(),
    });

    this.orderRepository.prependOrder(order);
    this.cartService.clear();
    this.eventBus.emit('order:placed', { order });
    return { ok: true, order };
  }

  getCurrentUserOrders(statusFilter) {
    const user = this.authService.currentUser;
    if (!user) return [];
    const targetStatuses =
      statusFilter === ORDER_FILTER_TABS.STATUS
        ? [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED]
        : statusFilter;
    return this.orderRepository.findByCustomer(user.phone, targetStatuses);
  }

  getPreferredInitialStatus() {
    const delivered = this.getCurrentUserOrders(ORDER_STATUS.DELIVERED);
    if (delivered.length > 0) return ORDER_FILTER_TABS.DELIVERED;
    const statusOrders = this.getCurrentUserOrders(ORDER_FILTER_TABS.STATUS);
    if (statusOrders.length > 0) return ORDER_FILTER_TABS.STATUS;
    return ORDER_FILTER_TABS.DELIVERED;
  }
}
