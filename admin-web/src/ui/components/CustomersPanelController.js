import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';
import { formatCurrency } from '../../utils/formatters.js';

/**
 * CustomersPanelController — Hiển thị danh sách khách hàng và lịch sử đặt mua.
 */
export class CustomersPanelController extends BaseComponent {
  /**
   * @param {HTMLElement} panelElement
   * @param {object} deps
   * @param {import('../../domain/services/AdminCustomerService.js').AdminCustomerService} deps.customerService
   * @param {import('./ModalController.js').ModalController} deps.modal
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(panelElement, { customerService, modal, eventBus }) {
    super(panelElement);
    this.customerService = customerService;
    this.modal = modal;
    this.searchQuery = '';

    this.searchInput = this.$('[data-customer-search]');
    this.containerEl = this.$('[data-customers-container]');

    this.listen(this.searchInput, 'input', () => {
      this.searchQuery = this.searchInput.value;
      this.render();
    });

    this.listen(this.containerEl, 'click', event => {
      const btn = event.target.closest('[data-customer-phone]');
      if (!btn) return;
      this.#openCustomerModal(btn.dataset.customerPhone);
    });

    this.registerCleanup(eventBus.on('orders:changed', () => this.render()));
    this.render();
  }

  render() {
    const customers = this.customerService.listCustomers(this.searchQuery);

    if (customers.length === 0) {
      this.containerEl.replaceChildren(
        createElement('p', {
          className: 'empty-state',
          text: 'Chưa có khách hàng nào khớp với từ khóa tìm kiếm.',
        })
      );
      return;
    }

    const rows = customers.map(customer =>
      createElement('tr', {}, [
        createElement('td', {}, [
          createElement('span', { className: 'data-table__primary', text: customer.customerName }),
        ]),
        createElement('td', { text: customer.phone }),
        createElement('td', { text: `${customer.orderCount} đơn` }),
        createElement('td', { className: 'data-table__price', text: formatCurrency(customer.totalSpent) }),
        createElement('td', {}, [
          createElement('div', { className: 'data-table__actions' }, [
            createElement('button', {
              className: 'button button--secondary button--compact',
              text: 'Xem đơn',
              attrs: { type: 'button' },
              dataset: { customerPhone: customer.phone || customer.customerName },
            }),
          ]),
        ]),
      ])
    );

    const table = createElement('div', { className: 'table-wrap' }, [
      createElement('table', { className: 'data-table' }, [
        createElement('thead', {}, [
          createElement('tr', {}, [
            createElement('th', { text: 'Khách hàng' }),
            createElement('th', { text: 'Số điện thoại' }),
            createElement('th', { text: 'Số đơn' }),
            createElement('th', { text: 'Tổng chi tiêu' }),
            createElement('th', { className: 'data-table__th-right', text: 'Thao tác' }),
          ]),
        ]),
        createElement('tbody', {}, rows),
      ]),
    ]);

    this.containerEl.replaceChildren(table);
  }

  #openCustomerModal(customerKey) {
    const customer = this.customerService
      .listCustomers('')
      .find(item => (item.phone || item.customerName) === customerKey);
    if (!customer) return;

    const orderItems = customer.orders.map(order =>
      createElement('div', { className: 'detail-box__meta' }, [
        createElement('p', {
          className: 'detail-box__line',
          text: `${order.shortCode} · ${order.statusLabel} · ${order.formattedTotal}`,
        }),
        createElement('p', {
          className: 'detail-box__line',
          text: `${order.formattedDate} — ${order.itemsSummary}`,
        }),
      ])
    );

    const closeBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Đóng',
      attrs: { type: 'button' },
    });
    closeBtn.addEventListener('click', () => this.modal.close());

    this.modal.openWith(customer.customerName, [
      createElement('div', { className: 'detail-box' }, [
        createElement('p', {
          className: 'detail-box__line',
          text: `Số điện thoại: ${customer.phone} · Tổng cộng ${customer.orderCount} đơn (${formatCurrency(customer.totalSpent)})`,
        }),
        ...orderItems,
      ]),
      createElement('div', { className: 'admin-form__actions' }, [closeBtn]),
    ]);
  }
}
