import { PRODUCT_GROUPS } from '../models/AdminProduct.js';
import { CATEGORY_TYPES } from '../repositories/AdminCategoryRepository.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminCategoryService — Quản lý danh sách Dịp tặng & Xuất xứ đồng bộ với PostgreSQL.
 */
export class AdminCategoryService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminCategoryRepository.js').AdminCategoryRepository} deps.categoryRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../../../../src/core/ApiClient.js').ApiClient | null} [deps.apiClient=null]
   */
  constructor({ categoryRepository, eventBus, apiClient = null }) {
    this.categoryRepository = categoryRepository;
    this.eventBus = eventBus;
    this.apiClient = apiClient;
  }

  listAll() {
    return this.categoryRepository.getAll();
  }

  getTypeForGroup(group) {
    return group === PRODUCT_GROUPS.FRUITS ? CATEGORY_TYPES.ORIGIN : CATEGORY_TYPES.OCCASION;
  }

  listLabelsForGroup(group) {
    const type = this.getTypeForGroup(group);
    return this.categoryRepository
      .getAll()
      .filter(item => item.type === type)
      .map(item => item.label);
  }

  async addCategory({ label, type }) {
    const cleanLabel = String(label || '').trim();
    const validType =
      type === CATEGORY_TYPES.ORIGIN ? CATEGORY_TYPES.ORIGIN : CATEGORY_TYPES.OCCASION;

    if (!cleanLabel) {
      return { ok: false, errorMessage: 'Vui lòng nhập tên dịp tặng hoặc xuất xứ.' };
    }

    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request('/api/admin/categories', {
          method: 'POST',
          body: { label: cleanLabel, type: validType },
        });
        if (!ok) {
          return { ok: false, errorMessage: data.errorMessage || 'Không thể thêm danh mục.' };
        }
        if (Array.isArray(data.categories)) {
          this.categoryRepository.saveAll(data.categories);
        }
        this.eventBus.emit('categories:changed', { id: data.category?.id });
        return { ok: true, category: data.category };
      } catch {
        // fallback
      }
    }

    const normalized = normalizeSearchText(cleanLabel);
    const exists = this.categoryRepository
      .getAll()
      .some(item => item.type === validType && normalizeSearchText(item.label) === normalized);
    if (exists) {
      return { ok: false, errorMessage: `"${cleanLabel}" đã có trong danh sách.` };
    }

    const entity = {
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: validType,
      label: cleanLabel,
    };
    this.categoryRepository.saveAll([...this.categoryRepository.getAll(), entity]);
    this.eventBus.emit('categories:changed', { id: entity.id });
    return { ok: true, category: entity };
  }

  async ensureForGroup(label, group) {
    const cleanLabel = String(label || '').trim();
    if (!cleanLabel) return;
    const type = this.getTypeForGroup(group);
    const normalized = normalizeSearchText(cleanLabel);
    const exists = this.categoryRepository
      .getAll()
      .some(item => item.type === type && normalizeSearchText(item.label) === normalized);
    if (!exists) {
      await this.addCategory({ label: cleanLabel, type });
    }
  }

  async deleteCategory(categoryId) {
    if (this.apiClient) {
      try {
        const { ok, data } = await this.apiClient.request(
          `/api/admin/categories/${encodeURIComponent(categoryId)}`,
          { method: 'DELETE' }
        );
        if (ok && Array.isArray(data.categories)) {
          this.categoryRepository.saveAll(data.categories);
          this.eventBus.emit('categories:changed', { id: categoryId });
          return;
        }
      } catch {
        // fallback
      }
    }

    this.categoryRepository.deleteById(categoryId);
    this.eventBus.emit('categories:changed', { id: categoryId });
  }
}
