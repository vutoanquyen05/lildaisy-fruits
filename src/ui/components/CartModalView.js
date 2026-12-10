import { createElement } from '../../utils/dom.js';
import { formatCurrency } from '../../utils/formatters.js';

function createTrashIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7');
  svg.append(path);
  return svg;
}

/**
 * CartModalView — Hiển thị danh sách giỏ hàng, tăng/giảm/nhập số lượng, xóa dòng & đặt hàng.
 * @param {object} params
 * @param {import('../../domain/services/CartService.js').CartService} params.cartService
 * @param {() => void} params.onRerenderCart
 * @param {() => void} params.onRequestCheckout
 * @returns {HTMLElement}
 */
export function renderCartModalView({ cartService, onRerenderCart, onRequestCheckout }) {
  const summaryEl = createElement('p', { className: 'cart-view__summary' });

  const syncSummaryText = () => {
    summaryEl.textContent = cartService.isEmpty
      ? 'Giỏ hàng đang trống.'
      : `Tạm tính · ${formatCurrency(cartService.totalAmount)}`;
  };

  const rows = cartService.getDetailedItems().map(line => {
    const { index, product, note } = line;
    let currentQty = line.quantity;

    const infoChildren = [
      createElement('p', { className: 'cart-item__heading' }, [
        createElement('strong', {
          className: 'cart-item__name',
          text: product.title,
        }),
        ` · ${product.formattedPrice}`,
      ]),
    ];

    if (note) {
      infoChildren.push(
        createElement('p', {
          className: 'cart-item__note',
          text: note,
        })
      );
    }

    const qtyInput = createElement('input', {
      className: 'cart-item__qty-input',
      attrs: {
        type: 'text',
        inputmode: 'numeric',
        pattern: '[0-9]+',
        value: currentQty,
        'aria-label': `Số lượng ${product.title}`,
      },
    });

    const minusBtn = createElement('button', {
      className: 'cart-item__step-btn',
      text: '−',
      attrs: { type: 'button', 'aria-label': 'Giảm số lượng' },
    });

    const plusBtn = createElement('button', {
      className: 'cart-item__step-btn',
      text: '+',
      attrs: { type: 'button', 'aria-label': 'Tăng số lượng' },
    });

    const removeBtn = createElement(
      'button',
      {
        className: 'cart-item__remove-btn',
        attrs: {
          type: 'button',
          'aria-label': `Xóa ${product.title} khỏi giỏ hàng`,
          title: 'Xóa khỏi giỏ hàng',
        },
      },
      [createTrashIcon()]
    );

    qtyInput.addEventListener('input', () => {
      const parsed = Number(qtyInput.value);
      if (/^\d+$/.test(qtyInput.value) && Number.isSafeInteger(parsed) && parsed > 0) {
        currentQty = parsed;
        cartService.setItemQuantity(index, parsed);
        syncSummaryText();
      }
    });

    qtyInput.addEventListener('blur', () => {
      qtyInput.value = String(currentQty);
    });

    qtyInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') qtyInput.blur();
    });

    const handleStep = delta => {
      const next = currentQty + delta;
      if (next <= 0) {
        cartService.removeItem(index);
        onRerenderCart();
        return;
      }
      currentQty = next;
      cartService.setItemQuantity(index, next);
      qtyInput.value = String(currentQty);
      syncSummaryText();
    };

    minusBtn.addEventListener('click', () => handleStep(-1));
    plusBtn.addEventListener('click', () => handleStep(1));
    removeBtn.addEventListener('click', () => {
      cartService.removeItem(index);
      onRerenderCart();
    });

    return createElement('article', { className: 'cart-item' }, [
      createElement('div', { className: 'cart-item__info' }, infoChildren),
      createElement('div', { className: 'cart-item__controls' }, [
        minusBtn,
        qtyInput,
        plusBtn,
        removeBtn,
      ]),
      createElement('img', {
        className: 'cart-item__thumb',
        attrs: {
          src: product.image,
          alt: product.title,
          width: 76,
          height: 76,
        },
      }),
    ]);
  });

  syncSummaryText();

  const viewChildren = [
    createElement('h2', {
      className: 'modal__title',
      text: 'Giỏ hàng',
      attrs: { id: 'shop-modal-title', tabindex: '-1' },
    }),
    createElement('div', { className: 'cart-view__list' }, rows),
    summaryEl,
  ];

  if (!cartService.isEmpty) {
    const clearBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Bỏ giỏ hàng',
      attrs: { type: 'button' },
      dataset: { cartClear: '' },
    });
    clearBtn.addEventListener('click', () => {
      cartService.clear();
      onRerenderCart();
    });

    const checkoutBtn = createElement('button', {
      className: 'button',
      text: 'Đặt hàng',
      attrs: { type: 'button' },
      dataset: { cartCheckout: '' },
    });
    checkoutBtn.addEventListener('click', onRequestCheckout);

    viewChildren.push(
      createElement('div', { className: 'cart-view__actions' }, [clearBtn, checkoutBtn])
    );
  }

  return createElement('div', { className: 'cart-view' }, viewChildren);
}
