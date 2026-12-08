import { createElement } from '../../utils/dom.js';
import { formatCurrency } from '../../utils/formatters.js';

function createCaretIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'checkout-combobox__caret');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'm6 9 6 6 6-6');
  svg.append(path);
  return svg;
}

/**
 * CheckoutConfirmView — Màn hình xác nhận đặt hàng trong Shop Modal
 * với ô chọn địa chỉ dạng combo box (kèm tùy chọn "Thêm địa chỉ...").
 *
 * @param {object} params
 * @param {import('../../domain/services/CartService.js').CartService} params.cartService
 * @param {import('../../domain/models/Address.js').Address[]} params.addresses
 * @param {string | null} [params.selectedAddressId]
 * @param {() => void} params.onAddAddress
 * @param {() => void} params.onBackToCart
 * @param {(address: import('../../domain/models/Address.js').Address) => void} params.onConfirmOrder
 */
export function renderCheckoutConfirmView({
  cartService,
  addresses,
  selectedAddressId = null,
  onAddAddress,
  onBackToCart,
  onConfirmOrder,
}) {
  let activeId =
    selectedAddressId && addresses.some(a => a.id === selectedAddressId)
      ? selectedAddressId
      : addresses.find(a => a.isDefault)?.id || null;
  let isMenuOpen = false;

  const errorEl = createElement('p', {
    className: 'auth-form__error',
    attrs: { role: 'alert' },
    dataset: { checkoutError: '' },
  });

  const valueBox = createElement('span', { className: 'checkout-combobox__value' });
  const triggerBtn = createElement(
    'button',
    {
      className: 'checkout-combobox__trigger',
      attrs: {
        type: 'button',
        role: 'combobox',
        'aria-expanded': 'false',
        'aria-haspopup': 'listbox',
      },
      dataset: { checkoutAddressTrigger: '' },
    },
    [valueBox, createCaretIcon()]
  );

  const menuEl = createElement('div', {
    className: 'checkout-combobox__menu',
    attrs: { role: 'listbox', hidden: true },
    dataset: { checkoutAddressMenu: '' },
  });

  const comboboxEl = createElement('div', { className: 'checkout-combobox' }, [triggerBtn, menuEl]);

  const syncTrigger = () => {
    const selected = addresses.find(a => a.id === activeId) || null;
    if (!selected) {
      valueBox.replaceChildren(
        createElement('span', {
          className: 'checkout-combobox__placeholder',
          text: 'Chọn địa chỉ giao hàng...',
        })
      );
      return;
    }

    valueBox.replaceChildren(
      createElement('span', { className: 'checkout-combobox__contact', text: selected.contactSummary }),
      createElement('span', { className: 'checkout-combobox__addr', text: selected.fullAddress })
    );
  };

  const renderMenu = () => {
    const addressOptions = addresses.map(addr => {
      const isSelected = addr.id === activeId;
      const optBtn = createElement(
        'button',
        {
          className: `checkout-combobox__option${isSelected ? ' checkout-combobox__option--selected' : ''}`,
          attrs: { type: 'button', role: 'option', 'aria-selected': String(isSelected) },
          dataset: { checkoutAddressOption: addr.id },
        },
        [
          createElement('span', { className: 'checkout-combobox__option-head' }, [
            createElement('span', { className: 'checkout-combobox__contact', text: addr.contactSummary }),
            addr.isDefault
              ? createElement('span', { className: 'address-card__badge', text: 'Mặc định' })
              : null,
          ]),
          createElement('span', { className: 'checkout-combobox__addr', text: addr.fullAddress }),
        ]
      );

      optBtn.addEventListener('click', () => {
        activeId = addr.id;
        errorEl.textContent = '';
        syncTrigger();
        renderMenu();
        setMenuOpen(false);
      });

      return optBtn;
    });

    const addOption = createElement('button', {
      className: 'checkout-combobox__option checkout-combobox__option--add',
      text: '+ Thêm địa chỉ...',
      attrs: { type: 'button', role: 'option' },
      dataset: { checkoutAddAddress: '' },
    });
    addOption.addEventListener('click', () => {
      setMenuOpen(false);
      onAddAddress(activeId);
    });

    menuEl.replaceChildren(...addressOptions, addOption);
  };

  const setMenuOpen = open => {
    isMenuOpen = open;
    menuEl.hidden = !open;
    triggerBtn.setAttribute('aria-expanded', String(open));
  };

  triggerBtn.addEventListener('click', () => {
    setMenuOpen(!isMenuOpen);
  });

  const handleOutsideClick = event => {
    if (isMenuOpen && !comboboxEl.contains(/** @type {Node} */ (event.target))) {
      setMenuOpen(false);
    }
  };
  document.addEventListener('click', handleOutsideClick);

  const summaryItems = cartService.getDetailedItems().map(({ product, quantity, lineTotal }) =>
    createElement('li', { text: `${product.title} × ${quantity} · ${formatCurrency(lineTotal)}` })
  );

  const backBtn = createElement('button', {
    className: 'button button--secondary',
    text: 'Quay lại giỏ hàng',
    attrs: { type: 'button' },
  });
  backBtn.addEventListener('click', onBackToCart);

  const confirmBtn = createElement('button', {
    className: 'button',
    text: 'Xác nhận đặt hàng',
    attrs: { type: 'submit' },
    dataset: { checkoutSubmit: '' },
  });

  const formEl = createElement('form', { className: 'checkout-confirm', attrs: { novalidate: true } }, [
    createElement('h2', {
      className: 'modal__title',
      text: 'Xác nhận đặt hàng',
      attrs: { id: 'shop-modal-title', tabindex: '-1' },
    }),
    createElement('div', { className: 'checkout-confirm__field' }, [
      createElement('span', { className: 'checkout-confirm__label', text: 'Địa chỉ giao hàng' }),
      comboboxEl,
    ]),
    createElement('div', { className: 'checkout-confirm__summary' }, [
      createElement('ul', { className: 'checkout-confirm__items' }, summaryItems),
      createElement('p', {
        className: 'checkout-confirm__total',
        text: `Tổng cộng: ${formatCurrency(cartService.totalAmount)}`,
      }),
    ]),
    errorEl,
    createElement('div', { className: 'checkout-confirm__actions' }, [backBtn, confirmBtn]),
  ]);

  formEl.addEventListener('submit', event => {
    event.preventDefault();
    const selected = addresses.find(a => a.id === activeId) || null;
    if (!selected) {
      errorEl.textContent = 'Vui lòng chọn hoặc thêm địa chỉ giao hàng.';
      setMenuOpen(true);
      triggerBtn.focus();
      return;
    }
    onConfirmOrder(selected);
  });

  syncTrigger();
  renderMenu();

  return {
    element: formEl,
    destroy: () => {
      document.removeEventListener('click', handleOutsideClick);
    },
  };
}
