import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminCustomerService — Tổng hợp danh sách khách hàng từ dữ liệu đơn hàng.
 */
export class AdminCustomerService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminOrderRepository.js').AdminOrderRepository} deps.orderRepository
   */
  constructor({ orderRepository }) {
    this.orderRepository = orderRepository;
  }

  /**
   * Trả về danh sách khách hàng duy nhất theo số điện thoại kèm tổng đơn & chi tiêu.
   * @param {string} [query='']
   */
  listCustomers(query = '') {
    const customerMap = new Map();

    for (const order of this.orderRepository.findAllOrders()) {
      const key = order.phone || order.customerName;
      if (!key) continue;

      if (!customerMap.has(key)) {
        customerMap.set(key, {
          phone: order.phone,
          customerName: order.customerName,
          orderCount: 0,
          totalSpent: 0,
          lastOrderAt: order.createdAt,
          orders: [],
        });
      }

      const entry = customerMap.get(key);
      entry.orderCount += 1;
      entry.totalSpent += order.totalAmount;
      entry.orders.push(order);
      if (order.createdAt > entry.lastOrderAt) {
        entry.lastOrderAt = order.createdAt;
        entry.customerName = order.customerName || entry.customerName;
      }
    }

    const normalizedQuery = normalizeSearchText(query);
    return Array.from(customerMap.values())
      .filter(customer => {
        if (!normalizedQuery) return true;
        const searchable = normalizeSearchText(`${customer.customerName} ${customer.phone}`);
        return searchable.includes(normalizedQuery);
      })
      .sort((a, b) => b.lastOrderAt - a.lastOrderAt);
  }
}
