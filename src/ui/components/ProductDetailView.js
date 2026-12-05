import { createElement } from '../../utils/dom.js';

/**
 * ProductDetailView — Hiển thị chi tiết sản phẩm và nhận lời chúc/ghi chú khi thêm vào giỏ.
 * @param {object} params
 * @param {import('../../domain/models/Product.js').Product} params.product
 * @param {(note: string) => void} params.onAddToCart
 * @returns {HTMLElement}
 */
export function renderProductDetailView({ product, onAddToCart }) {
  const noteTextarea = createElement('textarea', {
    className: 'product-detail__note-input',
    attrs: {
      id: 'product-detail-note',
      rows: 3,
      maxlength: 300,
      placeholder: 'Nhập nội dung...',
    },
  });

  const addButton = createElement('button', {
    className: 'button product-detail__submit',
    text: 'Thêm vào giỏ hàng',
    attrs: { type: 'button' },
  });

  addButton.addEventListener('click', () => {
    onAddToCart(noteTextarea.value.trim());
  });

  return createElement('div', { className: 'product-detail' }, [
    createElement('div', { className: 'product-detail__media' }, [
      createElement('img', {
        className: 'product-detail__image',
        attrs: {
          src: product.image,
          alt: product.title,
        },
      }),
    ]),
    createElement('p', {
      className: 'product-detail__eyebrow',
      text: product.category,
    }),
    createElement('h2', {
      className: 'product-detail__title',
      text: product.title,
      attrs: { id: 'shop-modal-title', tabindex: '-1' },
    }),
    createElement('p', {
      className: 'product-detail__price',
      text: product.formattedPrice,
    }),
    createElement(
      'div',
      { className: 'product-detail__description' },
      product.descriptionLines.map(line =>
        createElement('p', {
          className: 'product-detail__description-line',
          text: line,
        })
      )
    ),
    createElement(
      'label',
      {
        className: 'product-detail__note-label',
        attrs: { for: 'product-detail-note' },
      },
      [
        `${product.noteLabel} `,
        createElement('small', {
          className: 'product-detail__note-hint',
          text: '(tùy chọn)',
        }),
      ]
    ),
    noteTextarea,
    addButton,
  ]);
}
