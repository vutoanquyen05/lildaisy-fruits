import { BaseRepository } from '../../core/BaseRepository.js';

export const CATEGORY_TYPES = Object.freeze({
  OCCASION: 'occasion',
  ORIGIN: 'origin',
});

export const CATEGORY_TYPE_LABELS = Object.freeze({
  [CATEGORY_TYPES.OCCASION]: 'Dịp tặng',
  [CATEGORY_TYPES.ORIGIN]: 'Xuất xứ',
});

const INITIAL_CATEGORIES = [
  { id: 'cat-occ-1', type: CATEGORY_TYPES.OCCASION, label: 'Tri ân' },
  { id: 'cat-occ-2', type: CATEGORY_TYPES.OCCASION, label: 'Thăm hỏi' },
  { id: 'cat-occ-3', type: CATEGORY_TYPES.OCCASION, label: 'Sinh nhật' },
  { id: 'cat-ori-1', type: CATEGORY_TYPES.ORIGIN, label: 'New Zealand' },
  { id: 'cat-ori-2', type: CATEGORY_TYPES.ORIGIN, label: 'Úc' },
  { id: 'cat-ori-3', type: CATEGORY_TYPES.ORIGIN, label: 'Mỹ' },
  { id: 'cat-ori-4', type: CATEGORY_TYPES.ORIGIN, label: 'Pháp' },
  { id: 'cat-ori-5', type: CATEGORY_TYPES.ORIGIN, label: 'Hàn Quốc' },
  { id: 'cat-ori-6', type: CATEGORY_TYPES.ORIGIN, label: 'Thái Lan' },
];

/**
 * AdminCategoryRepository — Lưu trữ danh sách Dịp tặng và Xuất xứ.
 */
export class AdminCategoryRepository extends BaseRepository {
  /**
   * @param {import('../../core/StorageAdapter.js').StorageAdapter} storage
   * @param {string} [storageKey='lildaisy.admin.categories.v1']
   */
  constructor(storage, storageKey = 'lildaisy.admin.categories.v1') {
    super(storage, storageKey, 'id');
    if (this.storage.get(this.storageKey, null) === null) {
      this.saveAll(INITIAL_CATEGORIES);
    }
  }
}
