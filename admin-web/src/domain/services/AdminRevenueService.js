import { normalizeSearchText } from '../../utils/formatters.js';
import { ORDER_STATUS } from '../models/Order.js';

function parseBoundedNumber(value, min, max) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return { provided: false, valid: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { provided: true, valid: false, value: null };
  const num = Number(trimmed);
  if (num < min || num > max) return { provided: true, valid: false, value: null };
  return { provided: true, valid: true, value: num };
}

function formatPeriodLabel({ day, month, year }) {
  const d = String(day ?? '').trim();
  const m = String(month ?? '').trim();
  const y = String(year ?? '').trim();
  if (d && m && y) {
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  const parts = [];
  if (d) parts.push(`Ngày ${d.padStart(2, '0')}`);
  if (m) parts.push(`Tháng ${m.padStart(2, '0')}`);
  if (y) parts.push(`Năm ${y}`);
  return parts.length > 0 ? parts.join(' · ') : 'Tất cả thời gian';
}

/**
 * AdminRevenueService — Tổng hợp doanh thu các đơn đã giao thành công, lọc ngày/tháng/năm và đồng bộ lên Google Sheets.
 */
export class AdminRevenueService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminOrderRepository.js').AdminOrderRepository} deps.orderRepository
   * @param {string} [deps.sheetUrl='']
   * @param {import('../../../../src/core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ orderRepository, sheetUrl = '', apiClient = null }) {
    this.orderRepository = orderRepository;
    this.sheetUrl = String(sheetUrl || '').trim();
    this.apiClient = apiClient;
  }

  /**
   * Lấy danh sách đơn hàng đã giao thành công.
   */
  getDeliveredOrders() {
    return this.orderRepository
      .findAllOrders()
      .filter(order => order.status === ORDER_STATUS.DELIVERED);
  }

  /**
   * Danh sách năm có dữ liệu (luôn kèm năm hiện tại), sắp xếp mới nhất trước.
   * @returns {number[]}
   */
  getAvailableYears() {
    const years = new Set([new Date().getFullYear()]);
    for (const order of this.getDeliveredOrders()) {
      years.add(new Date(order.createdAt).getFullYear());
    }
    return Array.from(years).sort((a, b) => b - a);
  }

  /**
   * Tổng hợp doanh thu theo ngày / tháng / năm (bỏ trống toàn bộ để xem tất cả) và từ khóa tìm kiếm.
   * @param {object} [criteria]
   * @param {string | number | null} [criteria.day=null]
   * @param {string | number | null} [criteria.month=null]
   * @param {string | number | null} [criteria.year=null]
   * @param {string} [criteria.query='']
   */
  summarize({ day = null, month = null, year = null, query = '' } = {}) {
    const parsedDay = parseBoundedNumber(day, 1, 31);
    const parsedMonth = parseBoundedNumber(month, 1, 12);
    const parsedYear = parseBoundedNumber(year, 1900, 2100);

    if (!parsedDay.valid || !parsedMonth.valid || !parsedYear.valid) {
      return { orders: [], orderCount: 0, totalRevenue: 0 };
    }

    const normalizedQuery = normalizeSearchText(query);
    const delivered = this.getDeliveredOrders();

    const filtered = delivered.filter(order => {
      if (normalizedQuery) {
        const matchesQuery = [order.shortCode, order.id, order.phone, order.customerName].some(
          field => normalizeSearchText(field).includes(normalizedQuery)
        );
        if (!matchesQuery) return false;
      }

      const d = new Date(order.createdAt);
      if (parsedDay.value !== null && d.getDate() !== parsedDay.value) return false;
      if (parsedMonth.value !== null && d.getMonth() + 1 !== parsedMonth.value) return false;
      if (parsedYear.value !== null && d.getFullYear() !== parsedYear.value) return false;

      return true;
    });

    const totalRevenue = filtered.reduce((sum, order) => sum + order.totalAmount, 0);
    return {
      orders: filtered,
      orderCount: filtered.length,
      totalRevenue,
    };
  }

  /**
   * Đẩy danh sách đơn đã lọc lên sheet "Doanh thu" trên Google Sheets.
   * @param {object} [criteria]
   * @param {string | number | null} [criteria.day=null]
   * @param {string | number | null} [criteria.month=null]
   * @param {string | number | null} [criteria.year=null]
   * @param {string} [criteria.query='']
   */
  async syncToSheet({ day = null, month = null, year = null, query = '' } = {}) {
    const { orders, totalRevenue } = this.summarize({ day, month, year, query });
    const periodLabel = formatPeriodLabel({ day, month, year });
    const payload = {
      action: 'syncRevenue',
      periodLabel,
      orders: orders.map(order => ({
        id: order.id,
        shortCode: order.shortCode,
        formattedDate: order.formattedDate,
        customerName: order.customerName,
        phone: order.phone,
        itemsSummary: order.itemsSummary,
        itemsDetail: order.lines.join(', '),
        totalAmount: order.totalAmount,
      })),
    };

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/admin/revenue/sync-sheet', {
          method: 'POST',
          body: { periodLabel, orders: payload.orders },
        });
        if (!ok) {
          return {
            ok: false,
            errorMessage: data.errorMessage || 'Không thể cập nhật dữ liệu lên Google Sheets.',
          };
        }
        return {
          ok: true,
          updatedCount: Number(data.updatedCount ?? orders.length),
          totalRevenue,
        };
      } catch {
        // Rơi xuống gửi trực tiếp nếu Backend tạm dừng
      }
    }

    if (!this.sheetUrl) {
      return { ok: false, errorMessage: 'Chưa cấu hình URL Google Sheets.' };
    }

    try {
      const response = await fetch(this.sheetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return {
          ok: false,
          errorMessage: `Máy chủ Google Sheets phản hồi lỗi (${response.status}).`,
        };
      }

      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        return {
          ok: false,
          errorMessage:
            'Apps Script chưa trả về JSON hợp lệ. Hãy cập nhật mã appscripts/feedback-to-sheets.gs và triển khai phiên bản mới.',
        };
      }

      if (!data.ok || data.sheet !== 'Doanh thu') {
        return {
          ok: false,
          errorMessage:
            data.error ||
            'Apps Script chưa hỗ trợ sheet "Doanh thu". Hãy cập nhật mã appscripts/feedback-to-sheets.gs và triển khai phiên bản mới.',
        };
      }

      return {
        ok: true,
        updatedCount: Number(data.updatedCount ?? orders.length),
        totalRevenue,
      };
    } catch {
      return {
        ok: false,
        errorMessage: 'Không thể kết nối Google Sheets. Vui lòng kiểm tra mạng và thử lại.',
      };
    }
  }
}
