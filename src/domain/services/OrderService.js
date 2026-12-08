import { Order, ORDER_FILTER_TABS, ORDER_STATUS } from '../models/Order.js';
import { formatCurrency } from '../../utils/formatters.js';

/**
 * OrderService — Điều phối nghiệp vụ tạo đơn hàng từ giỏ hàng và truy vấn đơn hàng.
 * Giữ CartService, AuthService và OrderRepository tách biệt rõ ràng (SRP & DIP).
 */
export class OrderService {
  /**
   * @param {object} deps
   * @param {import('../repositories/OrderRepository.js').OrderRepository} deps.orderRepository
   * @param {import('./CartService.js').CartService} deps.cartService
   * @param {import('./AuthService.js').AuthService} deps.authService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ orderRepository, cartService, authService, eventBus }) {
    this.orderRepository = orderRepository;
    this.cartService = cartService;
    this.authService = authService;
    this.eventBus = eventBus;

    // Đồng bộ số điện thoại/tên khách hàng trên các đơn đã lưu nếu hồ sơ thay đổi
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

  /**
   * Kiểm tra điều kiện mở bước xác nhận đặt hàng (đã đăng nhập & giỏ có sản phẩm).
   * @returns {{ ok: true } | { ok: false, reason: 'unauthenticated' | 'empty_cart' }}
   */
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
   * Tạo đơn hàng mới từ giỏ hàng hiện tại kèm địa chỉ giao hàng đã chọn.
   * @param {object} [options]
   * @param {import('../models/Address.js').Address | null} [options.address]
   * @returns {{ ok: true, order: Order } | { ok: false, reason: 'unauthenticated' | 'empty_cart' | 'missing_address' }}
   */
  placeOrderFromCart({ address = null } = {}) {
    const check = this.canCheckout();
    if (!check.ok) return check;
    if (!address) {
      return { ok: false, reason: 'missing_address' };
    }

    const user = this.authService.currentUser;
    const detailedItems = this.cartService.getDetailedItems();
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

  /**
   * Lấy danh sách đơn hàng của tài khoản hiện tại theo tab hoặc trạng thái lọc.
   * @param {string | string[]} statusFilter
   * @returns {Order[]}
   */
  getCurrentUserOrders(statusFilter) {
    const user = this.authService.currentUser;
    if (!user) return [];
    const targetStatuses =
      statusFilter === ORDER_FILTER_TABS.STATUS
        ? [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED]
        : statusFilter;
    return this.orderRepository.findByCustomer(user.phone, targetStatuses);
  }

  /**
   * Chọn tab đơn hàng mặc định hợp lý khi mở mục Đơn hàng từ Tài khoản:
   * Nếu vừa có đơn chờ/đã duyệt mà chưa có đơn 'delivered', ưu tiên hiển thị 'status'.
   * @returns {string}
   */
  getPreferredInitialStatus() {
    const delivered = this.getCurrentUserOrders(ORDER_STATUS.DELIVERED);
    if (delivered.length > 0) return ORDER_FILTER_TABS.DELIVERED;
    const statusOrders = this.getCurrentUserOrders(ORDER_FILTER_TABS.STATUS);
    if (statusOrders.length > 0) return ORDER_FILTER_TABS.STATUS;
    return ORDER_FILTER_TABS.DELIVERED;
  }
}
