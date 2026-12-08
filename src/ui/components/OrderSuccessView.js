import { createElement } from '../../utils/dom.js';

/**
 * OrderSuccessView — Màn hình xác nhận đặt hàng thành công trong Shop Modal.
 * @param {object} params
 * @param {import('../../domain/models/Order.js').Order} params.order
 * @param {() => void} params.onViewOrders
 * @param {() => void} params.onBackToCart
 * @returns {HTMLElement}
 */
export function renderOrderSuccessView({ order, onViewOrders, onBackToCart }) {
  const viewOrdersBtn = createElement('button', {
    className: 'text-link',
    text: 'Xem đơn hàng',
    attrs: { type: 'button' },
  });
  viewOrdersBtn.addEventListener('click', onViewOrders);

  const backToCartBtn = createElement('button', {
    className: 'text-link',
    text: 'Quay lại giỏ hàng',
    attrs: { type: 'button' },
  });
  backToCartBtn.addEventListener('click', onBackToCart);

  const lineItems = order.lines.map(lineText =>
    createElement('li', { text: lineText })
  );

  return createElement('div', { className: 'order-result' }, [
    createElement('h2', {
      className: 'modal__title',
      text: 'Đã đặt hàng',
      attrs: { id: 'shop-modal-title', tabindex: '-1' },
    }),
    createElement('p', {
      className: 'order-result__contact',
      text: order.shippingSummary,
    }),
    createElement('ul', { className: 'order-result__items' }, lineItems),
    createElement('strong', {
      className: 'order-result__total',
      text: order.formattedTotalLabel,
    }),
    createElement('p', {
      className: 'order-result__hint',
      text: 'Đơn đã được lưu trong Tài khoản → Đơn hàng → Tình trạng đơn hàng.',
    }),
    createElement('div', { className: 'order-result__actions' }, [
      viewOrdersBtn,
      backToCartBtn,
    ]),
  ]);
}
