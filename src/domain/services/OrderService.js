import { Order, ORDER_STATUS } from '../models/Order.js';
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
   * Tạo đơn hàng mới từ giỏ hàng hiện tại của khách đang đăng nhập.
   * @returns {{ ok: true, order: Order } | { ok: false, reason: 'unauthenticated' | 'empty_cart' }}
   */
  placeOrderFromCart() {
    const user = this.authService.currentUser;
    if (!user) {
      return { ok: false, reason: 'unauthenticated' };
    }
    if (this.cartService.isEmpty) {
      return { ok: false, reason: 'empty_cart' };
    }

    const detailedItems = this.cartService.getDetailedItems();
    const lines = detailedItems.map(({ product, quantity, note, lineTotal }) => {
      const base = `${product.title} × ${quantity} · ${formatCurrency(lineTotal)}`;
      return note ? `${base} — ${note}` : base;
    });

    const order = new Order({
      id: crypto.randomUUID(),
      customerName: user.name,
      phone: user.phone,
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
   * Lấy danh sách đơn hàng của tài khoản hiện tại theo trạng thái lọc.
   * @param {string} status
   * @returns {Order[]}
   */
  getCurrentUserOrders(status) {
    const user = this.authService.currentUser;
    if (!user) return [];
    return this.orderRepository.findByCustomer(user.phone, status);
  }

  /**
   * Chọn tab đơn hàng mặc định hợp lý khi mở mục Đơn hàng từ Tài khoản:
   * Nếu vừa có đơn 'pending' mà chưa có đơn 'delivered', ưu tiên hiển thị 'pending'.
   * @returns {string}
   */
  getPreferredInitialStatus() {
    const delivered = this.getCurrentUserOrders(ORDER_STATUS.DELIVERED);
    if (delivered.length > 0) return ORDER_STATUS.DELIVERED;
    const pending = this.getCurrentUserOrders(ORDER_STATUS.PENDING);
    if (pending.length > 0) return ORDER_STATUS.PENDING;
    return ORDER_STATUS.DELIVERED;
  }
}
