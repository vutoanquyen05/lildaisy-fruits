import { formatCurrency, normalizeSearchText } from '../../utils/formatters.js';

/**
 * Product — Thực thể sản phẩm cơ sở (OOP Inheritance & Liskov Substitution).
 * Mọi dòng sản phẩm mới (ví dụ Hộp quà Tết, Combo doanh nghiệp...) chỉ cần kế thừa
 * lớp này mà không phải sửa đổi UI Card, Modal chi tiết hay Giỏ hàng.
 */
export class Product {
  /**
   * @param {object} props
   * @param {number} props.id
   * @param {string} props.name
   * @param {number} props.price
   * @param {string} props.image
   */
  constructor({ id, name, price, image }) {
    this.id = id;
    this.name = name;
    this.price = price;
    this.image = image;
  }

  /** Tên hiển thị đầy đủ trên thẻ & giỏ hàng */
  get title() {
    return this.name;
  }

  /** Nhãn phân loại hiển thị phía trên tên sản phẩm */
  get category() {
    return 'Sản phẩm';
  }

  /** Mô tả chi tiết trong hộp thoại sản phẩm */
  get description() {
    return '';
  }

  /** Danh sách các dòng mô tả (LSP: lớp con có thể trả nhiều dòng) */
  get descriptionLines() {
    return this.description ? [this.description] : [];
  }

  /** Nhãn ghi chú cá nhân hóa khi thêm vào giỏ */
  get noteLabel() {
    return 'Ghi chú';
  }

  get formattedPrice() {
    return formatCurrency(this.price);
  }

  get searchableTitle() {
    return normalizeSearchText(this.title);
  }
}

/**
 * GiftArrangementProduct — Lớp cơ sở dùng chung cho các bộ quà phối trái cây (Giỏ quà / Hộp quà).
 */
class GiftArrangementProduct extends Product {
  /**
   * @param {object} props
   * @param {number} props.id
   * @param {string} props.name
   * @param {string} props.occasion
   * @param {number} props.price
   * @param {string} props.fruit
   * @param {string} props.finish
   * @param {string} props.image
   * @param {string} [titlePrefix='Giỏ']
   */
  constructor({ id, name, occasion, price, fruit, finish, image }, titlePrefix = 'Giỏ') {
    super({ id, name, price, image });
    this.occasion = occasion;
    this.fruit = fruit;
    this.finish = finish;
    this.titlePrefix = titlePrefix;
  }

  get title() {
    return `${this.titlePrefix} ${this.name}`;
  }

  get category() {
    return this.occasion;
  }

  get descriptionLines() {
    return [`${this.fruit}.`, `${this.finish}.`];
  }

  get description() {
    return this.descriptionLines.join(' ');
  }

  get noteLabel() {
    return 'Lời chúc trên thiệp';
  }
}

/**
 * GiftBasketProduct — Dòng sản phẩm Giỏ quà tặng trái cây.
 */
export class GiftBasketProduct extends GiftArrangementProduct {
  constructor(props) {
    super(props, 'Giỏ');
  }
}

/**
 * GiftBoxProduct — Dòng sản phẩm Hộp quà tặng trái cây.
 */
export class GiftBoxProduct extends GiftArrangementProduct {
  constructor(props) {
    super(props, 'Hộp');
  }
}

/**
 * ImportedFruitProduct — Dòng sản phẩm Hộp trái cây nhập khẩu (1 kg).
 */
export class ImportedFruitProduct extends Product {
  /**
   * @param {object} props
   * @param {number} props.id
   * @param {string} props.name
   * @param {string} props.origin
   * @param {number} props.price
   * @param {string} props.flavor
   * @param {string} props.image
   * @param {string} [props.unitWeight='1 kg']
   */
  constructor({ id, name, origin, price, flavor, image, unitWeight = '1 kg' }) {
    super({ id, name, price, image });
    this.origin = origin;
    this.flavor = flavor;
    this.unitWeight = unitWeight;
  }

  get category() {
    return this.origin;
  }

  get description() {
    return `${this.flavor}. Mỗi hộp gồm ${this.unitWeight} ${this.name.toLowerCase()}.`;
  }

  get noteLabel() {
    return 'Ghi chú cho cửa hàng';
  }
}
