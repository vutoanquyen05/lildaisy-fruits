import { BaseRepository } from '../../core/BaseRepository.js';
import { Order } from '../models/Order.js';

/**
 * OrderRepository — Quản lý lưu trữ đơn hàng (kế thừa BaseRepository).
 * Hiện tại lưu tạm thời trong phiên thông qua InMemoryStorageAdapter,
 * sẵn sàng chuyển đổi sang API/DB mà không ảnh hưởng tới OrderService hay UI.
 */
export class OrderRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.orders.session']
   */
  constructor(storage, storageKey = 'lildaisy.orders.session') {
    super(storage, storageKey, 'id');
  }

  /**
   * Lưu đơn hàng mới lên đầu danh sách (nếu chưa trùng ID).
   * @param {Order} order
   * @returns {Order}
   */
  prependOrder(order) {
    const all = this.getAll();
    if (!all.some(saved => saved.id === order.id)) {
      all.unshift({ ...order });
      this.saveAll(all);
    }
    return order;
  }

  /**
   * Lấy danh sách đơn hàng của một số điện thoại theo 1 hoặc nhiều trạng thái.
   * @param {string} phone
   * @param {string | string[]} [status]
   * @returns {Order[]}
   */
  findByCustomer(phone, status) {
    const allowedStatuses = Array.isArray(status) ? status : status ? [status] : null;
    return this.getAll()
      .filter(raw => raw.phone === phone && (!allowedStatuses || allowedStatuses.includes(raw.status)))
      .map(raw => new Order(raw));
  }
}
