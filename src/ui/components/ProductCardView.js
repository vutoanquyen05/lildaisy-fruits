import { createElement } from '../../utils/dom.js';

/**
 * Tạo thẻ sản phẩm chuẩn BEM (.product-card).
 * Làm việc với mọi lớp con kế thừa từ Product (Liskov Substitution).
 * @param {import('../../domain/models/Product.js').Product} product
 * @param {(product: import('../../domain/models/Product.js').Product) => void} onSelect
 * @returns {HTMLButtonElement}
 */
export function renderProductCard(product, onSelect) {
  const card = createElement(
    'button',
    {
      className: 'product-card',
      attrs: {
        type: 'button',
        'aria-label': `${product.title} — ${product.formattedPrice}`,
      },
    },
    [
      createElement('span', { className: 'product-card__media' }, [
        createElement('img', {
          className: 'product-card__image',
          attrs: {
            src: product.image,
            alt: product.title,
            decoding: 'async',
          },
        }),
      ]),
      createElement('span', { className: 'product-card__body' }, [
        createElement('span', {
          className: 'product-card__category',
          text: product.category,
        }),
        createElement('span', {
          className: 'product-card__title',
          text: product.title,
        }),
        createElement('span', {
          className: 'product-card__price',
          text: product.formattedPrice,
        }),
      ]),
    ]
  );

  card.addEventListener('click', () => onSelect(product));
  return card;
}
