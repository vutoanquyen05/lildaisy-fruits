import { BaseRepository } from '../../core/BaseRepository.js';
import { Order, ORDER_STATUS } from '../models/Order.js';
import { INITIAL_ORDERS } from '../data/seedData.js';

/**
 * AdminOrderRepository — Lưu trữ và truy vấn đơn hàng cho trang quản lý.
 */
export class AdminOrderRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.admin.orders.v1']
   */
  constructor(storage, storageKey = 'lildaisy.admin.orders.v1') {
    super(storage, storageKey, 'id');
    if (this.storage.get(this.storageKey, null) === null) {
      this.saveAll(INITIAL_ORDERS);
      return;
    }

    // Chuyển đổi đơn hàng cũ còn trạng thái 'shipping' sang 'pending' (Đang chờ duyệt)
    const validStatuses = new Set(Object.values(ORDER_STATUS));
    const current = this.getAll();
    let migrated = false;
    const normalized = current.map(item => {
      if (!validStatuses.has(item.status)) {
        migrated = true;
        return { ...item, status: ORDER_STATUS.PENDING };
      }
      return item;
    });
    if (migrated) {
      this.saveAll(normalized);
    }
  }

  /**
   * Lấy toàn bộ đơn hàng dưới dạng thực thể Order, mới nhất lên đầu.
   * @returns {Order[]}
   */
  findAllOrders() {
    return this.getAll()
      .map(raw => new Order(raw))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * Tìm đơn hàng theo ID.
   * @param {string} orderId
   * @returns {Order | null}
   */
  findOrderById(orderId) {
    const raw = this.findById(orderId);
    return raw ? new Order(raw) : null;
  }
}
