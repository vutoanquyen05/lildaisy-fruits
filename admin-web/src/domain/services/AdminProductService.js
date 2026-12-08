import { PRODUCT_GROUPS } from '../models/AdminProduct.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminProductService — Nghiệp vụ tìm kiếm, thêm, sửa, xóa sản phẩm.
 */
export class AdminProductService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminProductRepository.js').AdminProductRepository} deps.productRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ productRepository, eventBus }) {
    this.productRepository = productRepository;
    this.eventBus = eventBus;
  }

  /**
   * @param {object} [criteria]
   * @param {string} [criteria.group='all']
   * @param {string} [criteria.query='']
   */
  listProducts({ group = 'all', query = '' } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    return this.productRepository.findAllProducts().filter(product => {
      const matchesGroup = group === 'all' || product.group === group;
      const matchesQuery = !normalizedQuery || product.searchableText.includes(normalizedQuery);
      return matchesGroup && matchesQuery;
    });
  }

  getGroupCounts() {
    const all = this.productRepository.findAllProducts();
    return {
      all: all.length,
      [PRODUCT_GROUPS.BASKETS]: all.filter(p => p.group === PRODUCT_GROUPS.BASKETS).length,
      [PRODUCT_GROUPS.BOXES]: all.filter(p => p.group === PRODUCT_GROUPS.BOXES).length,
      [PRODUCT_GROUPS.FRUITS]: all.filter(p => p.group === PRODUCT_GROUPS.FRUITS).length,
    };
  }

  /**
   * @param {number} productId
   */
  getProductById(productId) {
    return this.productRepository.findProductById(productId);
  }

  /**
   * Thêm mới hoặc cập nhật thông tin sản phẩm.
   * @param {object} payload
   */
  saveProduct(payload) {
    const name = String(payload.name || '').trim();
    const category = String(payload.category || '').trim();
    const description = String(payload.description || '').trim();
    const image = String(payload.image || '').trim();
    const price = Number(payload.price);
    const group = Object.values(PRODUCT_GROUPS).includes(payload.group)
      ? payload.group
      : PRODUCT_GROUPS.BASKETS;
    const active = payload.active !== false;

    if (!name) {
      return { ok: false, errorMessage: 'Vui lòng nhập tên sản phẩm.' };
    }
    if (!category) {
      return { ok: false, errorMessage: 'Vui lòng nhập dịp tặng hoặc xuất xứ.' };
    }
    if (!Number.isFinite(price) || price <= 0) {
      return { ok: false, errorMessage: 'Giá sản phẩm phải lớn hơn 0.' };
    }

    const id = payload.id ? Number(payload.id) : this.productRepository.nextId();
    this.productRepository.upsert({ id, group, name, category, price, description, image, active });
    this.eventBus.emit('products:changed', { id });
    return { ok: true, id, isNew: !payload.id };
  }

  /**
   * @param {number} productId
   */
  deleteProduct(productId) {
    this.productRepository.deleteById(Number(productId));
    this.eventBus.emit('products:changed', { id: productId });
  }
}
