import { PRODUCT_GROUPS } from '../models/AdminProduct.js';
import { CATEGORY_TYPES } from '../repositories/AdminCategoryRepository.js';
import { normalizeSearchText } from '../../utils/formatters.js';

/**
 * AdminCategoryService — Quản lý danh sách Dịp tặng (cho Giỏ/Hộp quà) và Xuất xứ (cho Trái cây).
 */
export class AdminCategoryService {
  /**
   * @param {object} deps
   * @param {import('../repositories/AdminCategoryRepository.js').AdminCategoryRepository} deps.categoryRepository
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ categoryRepository, eventBus }) {
    this.categoryRepository = categoryRepository;
    this.eventBus = eventBus;
  }

  /**
   * Lấy toàn bộ danh sách Dịp tặng & Xuất xứ.
   */
  listAll() {
    return this.categoryRepository.getAll();
  }

  /**
   * Xác định loại danh mục ('occasion' | 'origin') tương ứng với nhóm sản phẩm.
   * @param {'baskets' | 'boxes' | 'fruits'} group
   */
  getTypeForGroup(group) {
    return group === PRODUCT_GROUPS.FRUITS ? CATEGORY_TYPES.ORIGIN : CATEGORY_TYPES.OCCASION;
  }

  /**
   * Lấy danh sách tên Dịp tặng hoặc Xuất xứ phù hợp với nhóm sản phẩm.
   * @param {'baskets' | 'boxes' | 'fruits'} group
   * @returns {string[]}
   */
  listLabelsForGroup(group) {
    const type = this.getTypeForGroup(group);
    return this.categoryRepository
      .getAll()
      .filter(item => item.type === type)
      .map(item => item.label);
  }

  /**
   * Thêm Dịp tặng hoặc Xuất xứ mới.
   * @param {object} payload
   * @param {string} payload.label
   * @param {'occasion' | 'origin'} payload.type
   */
  addCategory({ label, type }) {
    const cleanLabel = String(label || '').trim();
    const validType =
      type === CATEGORY_TYPES.ORIGIN ? CATEGORY_TYPES.ORIGIN : CATEGORY_TYPES.OCCASION;

    if (!cleanLabel) {
      return { ok: false, errorMessage: 'Vui lòng nhập tên dịp tặng hoặc xuất xứ.' };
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
    const all = [...this.categoryRepository.getAll(), entity];
    this.categoryRepository.saveAll(all);
    this.eventBus.emit('categories:changed', { id: entity.id });
    return { ok: true, category: entity };
  }

  /**
   * Nếu người dùng gõ tay giá trị mới trong combo box sản phẩm thì tự bổ sung vào danh sách.
   * @param {string} label
   * @param {'baskets' | 'boxes' | 'fruits'} group
   */
  ensureForGroup(label, group) {
    const cleanLabel = String(label || '').trim();
    if (!cleanLabel) return;
    const type = this.getTypeForGroup(group);
    const normalized = normalizeSearchText(cleanLabel);
    const exists = this.categoryRepository
      .getAll()
      .some(item => item.type === type && normalizeSearchText(item.label) === normalized);
    if (!exists) {
      this.addCategory({ label: cleanLabel, type });
    }
  }

  /**
   * @param {string} categoryId
   */
  deleteCategory(categoryId) {
    this.categoryRepository.deleteById(categoryId);
    this.eventBus.emit('categories:changed', { id: categoryId });
  }
}
