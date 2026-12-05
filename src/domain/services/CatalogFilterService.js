import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * CatalogFilterService — Bộ lọc & phân trang độc lập (SRP & OCP).
 * Không gắn cứng ngưỡng giá hay tên danh mục; nhận chiến lược lọc qua cấu hình.
 */
export class CatalogFilterService {
  /**
   * Lọc và phân trang danh sách sản phẩm theo tiêu chí truyền vào.
   * @param {object} params
   * @param {import('../models/Product.js').Product[]} params.items
   * @param {string} [params.searchQuery='']
   * @param {string} [params.category='Tất cả']
   * @param {(product: import('../models/Product.js').Product) => boolean} [params.budgetPredicate]
   * @param {number} [params.page=1]
   * @param {number} [params.pageSize=8]
   */
  filterAndPaginate({
    items,
    searchQuery = '',
    category = 'Tất cả',
    budgetPredicate = () => true,
    page = 1,
    pageSize = 8,
  }) {
    const normalizedQuery = normalizeSearchText(searchQuery);

    const matchedItems = items.filter(product => {
      const matchesQuery = !normalizedQuery || product.searchableTitle.includes(normalizedQuery);
      const matchesCategory = category === 'Tất cả' || product.category === category;
      const matchesBudget = budgetPredicate(product);
      return matchesQuery && matchesCategory && matchesBudget;
    });

    const totalItems = matchedItems.length;
    const pageCount = totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0;
    const safePage = pageCount > 0 ? Math.min(Math.max(1, page), pageCount) : 1;
    const offset = (safePage - 1) * pageSize;
    const pageItems = matchedItems.slice(offset, offset + pageSize);

    return {
      pageItems,
      totalItems,
      pageCount,
      currentPage: safePage,
      hasPrevious: safePage > 1,
      hasNext: safePage < pageCount,
    };
  }
}
