import { BaseComponent } from '../../core/BaseComponent.js';
import { ORDER_STATUS, ORDER_STATUS_LABELS } from '../../domain/models/Order.js';
import { createElement, renderFilterChips } from '../../utils/dom.js';
import { createDateTimePicker } from './DateTimePicker.js';

function createCalendarIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(svgNS, 'rect');
  rect.setAttribute('x', '3');
  rect.setAttribute('y', '4');
  rect.setAttribute('width', '18');
  rect.setAttribute('height', '18');
  rect.setAttribute('rx', '2');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M16 2v4M8 2v4M3 10h18');

  svg.append(rect, path);
  return svg;
}

const STATUS_BADGE_CLASSES = Object.freeze({
  [ORDER_STATUS.PENDING]: 'badge badge--pending',
  [ORDER_STATUS.APPROVED]: 'badge badge--approved',
  [ORDER_STATUS.DELIVERED]: 'badge badge--delivered',
});

/**
 * OrdersPanelController — Hiển thị, lọc, xem chi tiết và xác nhận đơn hàng.
 */
export class OrdersPanelController extends BaseComponent {
  /**
   * @param {HTMLElement} panelElement
   * @param {object} deps
   * @param {import('../../domain/services/AdminOrderService.js').AdminOrderService} deps.orderService
   * @param {import('./ModalController.js').ModalController} deps.modal
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(panelElement, { orderService, modal, toast, eventBus }) {
    super(panelElement);
    this.orderService = orderService;
    this.modal = modal;
    this.toast = toast;

    this.activeStatus = 'all';
    this.searchQuery = '';

    this.filtersEl = this.$('[data-order-filters]');
    this.searchInput = this.$('[data-order-search]');
    this.containerEl = this.$('[data-orders-container]');

    this.listen(this.filtersEl, 'click', event => {
      const chip = event.target.closest('[data-filter-value]');
      if (!chip) return;
      this.activeStatus = chip.dataset.filterValue;
      this.render();
    });

    this.listen(this.searchInput, 'input', () => {
      this.searchQuery = this.searchInput.value;
      this.#renderTable();
    });

    this.listen(this.containerEl, 'click', event => {
      const btn = event.target.closest('[data-order-detail]');
      if (!btn) return;
      this.#openOrderModal(btn.dataset.orderDetail);
    });

    this.registerCleanup(eventBus.on('orders:changed', () => this.render()));
    this.render();
  }

  render() {
    const counts = this.orderService.getStatusCounts();
    renderFilterChips(
      this.filtersEl,
      [
        { value: 'all', label: `Tất cả (${counts.all})` },
        {
          value: ORDER_STATUS.PENDING,
          label: `${ORDER_STATUS_LABELS[ORDER_STATUS.PENDING]} (${counts[ORDER_STATUS.PENDING]})`,
        },
        {
          value: ORDER_STATUS.APPROVED,
          label: `${ORDER_STATUS_LABELS[ORDER_STATUS.APPROVED]} (${counts[ORDER_STATUS.APPROVED]})`,
        },
        {
          value: ORDER_STATUS.DELIVERED,
          label: `${ORDER_STATUS_LABELS[ORDER_STATUS.DELIVERED]} (${counts[ORDER_STATUS.DELIVERED]})`,
        },
      ],
      this.activeStatus
    );
    this.#renderTable();
  }

  #renderTable() {
    const orders = this.orderService.listOrders({
      status: this.activeStatus,
      query: this.searchQuery,
    });

    if (orders.length === 0) {
      this.containerEl.replaceChildren(
        createElement('p', {
          className: 'empty-state',
          text: 'Không có đơn hàng nào khớp với điều kiện tìm kiếm.',
        })
      );
      return;
    }

    const rows = orders.map(order =>
      createElement('tr', {}, [
        createElement('td', {}, [
          createElement('span', { className: 'data-table__primary', text: order.shortCode }),
          createElement('span', { className: 'data-table__secondary', text: order.formattedDate }),
        ]),
        createElement('td', {}, [
          createElement('span', { className: 'data-table__primary', text: order.customerName }),
          createElement('span', { className: 'data-table__secondary', text: order.phone }),
        ]),
        createElement('td', { text: order.itemsSummary }),
        createElement('td', { className: 'data-table__price', text: order.formattedTotal }),
        createElement('td', {}, [
          createElement('span', {
            className: STATUS_BADGE_CLASSES[order.status] || 'badge badge--muted',
            text: order.statusLabel,
          }),
        ]),
        createElement('td', {}, [
          createElement('div', { className: 'data-table__actions' }, [
            createElement('button', {
              className: 'button button--secondary button--compact',
              text: 'Chi tiết',
              attrs: { type: 'button' },
              dataset: { orderDetail: order.id },
            }),
          ]),
        ]),
      ])
    );

    const table = createElement('div', { className: 'table-wrap' }, [
      createElement('table', { className: 'data-table' }, [
        createElement('thead', {}, [
          createElement('tr', {}, [
            createElement('th', { text: 'Mã đơn' }),
            createElement('th', { text: 'Khách hàng' }),
            createElement('th', { text: 'Sản phẩm' }),
            createElement('th', { text: 'Tổng tiền' }),
            createElement('th', { text: 'Trạng thái' }),
            createElement('th', { className: 'data-table__th-right', text: 'Thao tác' }),
          ]),
        ]),
        createElement('tbody', {}, rows),
      ]),
    ]);

    this.containerEl.replaceChildren(table);
  }

  #openOrderModal(orderId) {
    const order = this.orderService.getOrderById(orderId);
    if (!order) return;

    const closeBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Đóng',
      attrs: { type: 'button' },
    });
    closeBtn.addEventListener('click', () => this.modal.close());

    const actions = [closeBtn];
    if (order.status === ORDER_STATUS.PENDING) {
      const confirmBtn = createElement('button', {
        className: 'button',
        text: 'Xác nhận đơn',
        attrs: { type: 'button' },
        dataset: { orderConfirmStart: order.id },
      });
      confirmBtn.addEventListener('click', () => this.#openConfirmOrderModal(order));
      actions.push(confirmBtn);
    } else if (order.status === ORDER_STATUS.APPROVED) {
      const deliveredBtn = createElement('button', {
        className: 'button',
        text: 'Giao thành công',
        attrs: { type: 'button' },
        dataset: { orderMarkDelivered: order.id },
      });
      deliveredBtn.addEventListener('click', async () => {
        deliveredBtn.disabled = true;
        const result = await this.orderService.markDelivered(order.id);
        deliveredBtn.disabled = false;
        if (!result.ok) {
          this.toast.show(result.errorMessage);
          return;
        }
        this.modal.close();
        this.toast.show(`Đơn ${order.shortCode} đã giao thành công`);
      });
      actions.push(deliveredBtn);
    }

    const detailBox = createElement('div', { className: 'detail-box' }, [
      createElement('div', { className: 'detail-box__meta' }, [
        createElement('p', {
          className: 'detail-box__line',
          text: `Người nhận: ${order.recipientSummary}`,
        }),
        createElement('p', {
          className: 'detail-box__line',
          text: `Thời gian đặt: ${order.formattedDate}`,
        }),
        createElement('p', {
          className: 'detail-box__line',
          text: `Trạng thái: ${order.statusLabel}`,
        }),
        order.address
          ? createElement('p', { className: 'detail-box__line', text: `Địa chỉ: ${order.address}` })
          : null,
        order.note
          ? createElement('p', { className: 'detail-box__line', text: `Ghi chú khách: ${order.note}` })
          : null,
        order.estimatedDelivery
          ? createElement('p', {
              className: 'detail-box__line',
              text: `Thời gian giao dự kiến: ${order.estimatedDelivery}`,
            })
          : null,
        order.adminNote
          ? createElement('p', {
              className: 'detail-box__line',
              text: `Ghi chú xác nhận: ${order.adminNote}`,
            })
          : null,
      ]),
      createElement(
        'ul',
        { className: 'detail-box__items' },
        order.lines.map(line => createElement('li', { text: line }))
      ),
      createElement('p', {
        className: 'detail-box__total',
        text: `Tổng cộng: ${order.formattedTotal}`,
      }),
      createElement('div', { className: 'admin-form__actions' }, actions),
    ]);

    this.modal.openWith(`Chi tiết đơn ${order.shortCode}`, [detailBox]);
  }

  #openConfirmOrderModal(order) {
    const estimateInput = createElement('input', {
      className: 'field__control input-with-icon__input',
      attrs: {
        type: 'text',
        name: 'estimatedDelivery',
        id: 'order-estimated-delivery',
        required: true,
        value: order.estimatedDelivery || '',
        placeholder: 'VD: 07/12/2026 · 14:30',
      },
      dataset: { orderEstimatedInput: '' },
    });

    const calendarBtn = createElement(
      'button',
      {
        className: 'input-with-icon__btn',
        attrs: {
          type: 'button',
          'aria-label': 'Chọn ngày và giờ dự kiến',
          title: 'Chọn ngày và giờ dự kiến',
        },
        dataset: { orderDatetimeToggle: '' },
      },
      [createCalendarIcon()]
    );

    const picker = createDateTimePicker({ inputElement: estimateInput });
    calendarBtn.addEventListener('click', () => picker.toggle());

    const noteInput = createElement('textarea', {
      className: 'field__control',
      attrs: {
        name: 'adminNote',
        id: 'order-admin-note',
        placeholder: 'Ghi chú cho đơn hàng (nếu có)...',
      },
      dataset: { orderAdminNoteInput: '' },
    });
    noteInput.value = order.adminNote || '';

    const backBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Quay lại',
      attrs: { type: 'button' },
    });
    backBtn.addEventListener('click', () => this.#openOrderModal(order.id));

    const form = createElement('form', { className: 'admin-form' }, [
      createElement('div', { className: 'field' }, [
        createElement('label', {
          className: 'field__label',
          text: 'Thời gian giao dự kiến',
          attrs: { for: 'order-estimated-delivery' },
        }),
        createElement('div', { className: 'input-with-icon' }, [estimateInput, calendarBtn]),
        picker.element,
      ]),
      createElement('div', { className: 'field' }, [
        createElement('label', {
          className: 'field__label',
          text: 'Ghi chú',
          attrs: { for: 'order-admin-note' },
        }),
        noteInput,
      ]),
      createElement('div', { className: 'admin-form__actions' }, [
        backBtn,
        createElement('button', {
          className: 'button',
          text: 'Xác nhận đơn',
          attrs: { type: 'submit' },
          dataset: { orderConfirmSubmit: '' },
        }),
      ]),
    ]);

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submitBtn = form.querySelector('[data-order-confirm-submit]');
      if (submitBtn) submitBtn.disabled = true;
      const result = await this.orderService.confirmOrder(order.id, {
        estimatedDelivery: estimateInput.value,
        adminNote: noteInput.value,
      });
      if (submitBtn) submitBtn.disabled = false;
      if (!result.ok) {
        this.toast.show(result.errorMessage);
        estimateInput.focus();
        return;
      }
      this.modal.close();
      this.toast.show(`Đã xác nhận đơn ${order.shortCode}`);
    });

    this.modal.openWith(`Xác nhận đơn ${order.shortCode}`, [form]);
    estimateInput.focus();
  }
}
