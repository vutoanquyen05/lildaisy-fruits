import { PRODUCT_GROUPS } from '../models/AdminProduct.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminProductService — Nghiệp vụ tìm kiếm, thêm, sửa, xóa sản phẩm đồng bộ với PostgreSQL.
 */
export class AdminProductService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminProductRepository.js').AdminProductRepository} deps.productRepository
   * @param {import('../repositories/AdminCategoryRepository.js').AdminCategoryRepository} [deps.categoryRepository]
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../../../src/core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ productRepository, categoryRepository = null, eventBus, apiClient = null }) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.eventBus = eventBus;
    this.apiClient = apiClient;
  }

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

  getProductById(productId) {
    return this.productRepository.findProductById(productId);
  }

  async saveProduct(payload) {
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

    const isNew = !payload.id;

    if (this.apiClient) {
      try {
        const endpoint = isNew
          ? '/api/admin/products'
          : `/api/admin/products/${encodeURIComponent(payload.id)}`;
        const { ok, data } = await this.apiClient.request(endpoint, {
          method: isNew ? 'POST' : 'PUT',
          body: { group, name, category, price, description, image, active },
        });
        if (!ok) {
          return { ok: false, errorMessage: data.errorMessage || 'Không thể lưu sản phẩm.' };
        }
        if (Array.isArray(data.products)) {
          this.productRepository.saveAll(data.products);
        }
        if (this.categoryRepository && Array.isArray(data.categories)) {
          this.categoryRepository.saveAll(data.categories);
          this.eventBus.emit('categories:changed');
        }
        const savedId = Number(data.product?.id ?? payload.id);
        this.eventBus.emit('products:changed', { id: savedId });
        return { ok: true, id: savedId, isNew };
      } catch {
        // fallback
      }
    }

    const id = payload.id ? Number(payload.id) : this.productRepository.nextId();
    this.productRepository.upsert({ id, group, name, category, price, description, image, active });
    this.eventBus.emit('products:changed', { id });
    return { ok: true, id, isNew };
  }

  async deleteProduct(productId) {
    const id = Number(productId);
    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/admin/products/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        if (ok && Array.isArray(data.products)) {
          this.productRepository.saveAll(data.products);
          this.eventBus.emit('products:changed', { id });
          return;
        }
      } catch {
        // fallback
      }
    }

    this.productRepository.deleteById(id);
    this.eventBus.emit('products:changed', { id });
  }
}
