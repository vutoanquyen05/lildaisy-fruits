import { formatCurrency, normalizeSearchText } from '../../utils/formatters.js';

export const PRODUCT_GROUPS = Object.freeze({
  BASKETS: 'baskets',
  BOXES: 'boxes',
  FRUITS: 'fruits',
});

export const PRODUCT_GROUP_LABELS = Object.freeze({
  [PRODUCT_GROUPS.BASKETS]: 'Giỏ quà tặng',
  [PRODUCT_GROUPS.BOXES]: 'Hộp quà tặng',
  [PRODUCT_GROUPS.FRUITS]: 'Trái cây nhập khẩu',
});

/**
 * AdminProduct — Thực thể sản phẩm thống nhất cho trang quản lý.
 */
export class AdminProduct {
  /**
   * @param {object} props
   * @param {number} props.id
   * @param {'baskets' | 'boxes' | 'fruits'} props.group
   * @param {string} props.name
   * @param {string} props.category
   * @param {number} props.price
   * @param {string} [props.description='']
   * @param {string} [props.image='']
   * @param {boolean} [props.active=true]
   */
  constructor({ id, group, name, category, price, description = '', image = '', active = true }) {
    this.id = Number(id);
    this.group = group;
    this.name = String(name || '').trim();
    this.category = String(category || '').trim();
    this.price = Number(price) || 0;
    this.description = String(description || '').trim();
    this.image = String(image || '').trim();
    this.active = active !== false;
  }

  get groupLabel() {
    return PRODUCT_GROUP_LABELS[this.group] || 'Sản phẩm';
  }

  get formattedPrice() {
    return formatCurrency(this.price);
  }

  get statusLabel() {
    return this.active ? 'Đang bán' : 'Tạm ẩn';
  }

  get searchableText() {
    return normalizeSearchText(
      [this.name, this.category, this.groupLabel, this.description].join(' ')
    );
  }
}
