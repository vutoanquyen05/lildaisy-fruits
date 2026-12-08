import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';
import { formatCurrency } from '../../utils/formatters.js';
import { createDateFilterPicker } from './DateTimePicker.js';

const DATE_FIELDS = ['day', 'month', 'year'];

function createNumberList(min, max) {
  const list = [];
  for (let i = min; i <= max; i++) {
    list.push(String(i).padStart(2, '0'));
  }
  return list;
}

/**
 * RevenuePanelController — Hiển thị tổng hợp doanh thu đơn đã giao thành công, lọc theo 3 combo box ngày/tháng/năm + lịch + nút xóa + tìm kiếm.
 */
export class RevenuePanelController extends BaseComponent {
  /**
   * @param {HTMLElement} panelElement
   * @param {object} deps
   * @param {import('../../domain/services/AdminRevenueService.js').AdminRevenueService} deps.revenueService
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(panelElement, { revenueService, toast, eventBus }) {
    super(panelElement);
    this.revenueService = revenueService;
    this.toast = toast;

    this.dateValues = { day: '', month: '', year: '' };
    this.searchQuery = '';
    this.isSyncing = false;

    this.dateBarEl = this.$('[data-revenue-date-bar]');
    this.calendarToggleBtn = this.$('[data-revenue-calendar-toggle]');
    this.clearDateBtn = this.$('[data-revenue-date-clear]');
    this.searchInput = this.$('[data-revenue-search]');
    this.syncSheetBtn = this.$('[data-revenue-sync-sheet]');
    this.totalEl = this.$('[data-revenue-total]');
    this.countEl = this.$('[data-revenue-count]');
    this.containerEl = this.$('[data-revenue-container]');

    this.fieldEls = Object.fromEntries(
      DATE_FIELDS.map(field => [
        field,
        {
          input: this.$(`[data-revenue-input="${field}"]`),
          toggle: this.$(`[data-revenue-toggle="${field}"]`),
          menu: this.$(`[data-revenue-menu="${field}"]`),
        },
      ])
    );

    this.fieldOptions = {
      day: () => createNumberList(1, 31),
      month: () => createNumberList(1, 12),
      year: () => this.revenueService.getAvailableYears().map(String),
    };

    this.calendarPicker = createDateFilterPicker({
      onSelect: ({ day, month, year }) => {
        this.#setDateInputs({ day, month, year });
        this.#closeAllMenus();
        this.#renderSummaryAndTable();
      },
    });
    this.dateBarEl.append(this.calendarPicker.element);

    this.#bindFieldEvents();

    this.listen(this.calendarToggleBtn, 'click', () => {
      this.#closeAllMenus();
      this.calendarPicker.toggle(this.dateValues);
    });

    this.listen(this.clearDateBtn, 'click', () => {
      this.#setDateInputs({ day: '', month: '', year: '' });
      this.#closeAllMenus();
      this.calendarPicker.close();
      this.#renderSummaryAndTable();
    });

    this.listen(this.searchInput, 'input', () => {
      this.searchQuery = this.searchInput.value;
      this.#renderSummaryAndTable();
    });

    if (this.syncSheetBtn) {
      this.listen(this.syncSheetBtn, 'click', () => this.#handleSyncToSheet());
    }

    this.listen(document, 'click', event => {
      if (!this.dateBarEl.contains(event.target)) {
        this.#closeAllMenus();
        this.calendarPicker.close();
      }
    });

    this.registerCleanup(eventBus.on('orders:changed', () => this.render()));
    this.render();
  }

  render() {
    for (const field of DATE_FIELDS) {
      if (!this.fieldEls[field].menu.hidden) {
        this.#renderMenu(field, false);
      }
    }
    this.#renderSummaryAndTable();
  }

  async #handleSyncToSheet() {
    if (this.isSyncing) return;
    const labelTarget =
      this.syncSheetBtn.querySelector('[data-revenue-sync-label]') || this.syncSheetBtn;

    this.isSyncing = true;
    this.syncSheetBtn.disabled = true;
    labelTarget.textContent = 'Đang cập nhật...';

    const result = await this.revenueService.syncToSheet({
      ...this.dateValues,
      query: this.searchQuery,
    });

    this.isSyncing = false;
    this.syncSheetBtn.disabled = false;
    labelTarget.textContent = 'Cập nhật trên Sheets';

    if (!result.ok) {
      this.toast.show(result.errorMessage);
      return;
    }

    this.toast.show(`Đã cập nhật ${result.updatedCount} đơn lên sheet "Doanh thu"`);
  }

  #bindFieldEvents() {
    for (const field of DATE_FIELDS) {
      const { input, toggle, menu } = this.fieldEls[field];
      const maxLen = field === 'year' ? 4 : 2;

      this.listen(input, 'input', () => {
        input.value = input.value.replace(/[^0-9]/g, '').slice(0, maxLen);
        this.#renderMenu(field, true);
        this.#setMenuOpen(field, true);

        if (this.#isCompleteOrEmpty(field, input.value)) {
          this.dateValues[field] = input.value;
          this.#renderSummaryAndTable();
        }
      });

      this.listen(input, 'change', () => {
        this.dateValues[field] = input.value;
        this.#renderSummaryAndTable();
      });

      this.listen(input, 'keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          this.dateValues[field] = input.value;
          this.#setMenuOpen(field, false);
          this.#renderSummaryAndTable();
        } else if (event.key === 'Escape') {
          this.#closeAllMenus();
          this.calendarPicker.close();
        }
      });

      this.listen(toggle, 'click', () => {
        const willOpen = menu.hidden;
        this.#closeAllMenus();
        this.calendarPicker.close();
        if (willOpen) {
          this.#renderMenu(field, false);
          this.#setMenuOpen(field, true);
        }
      });

      this.listen(menu, 'click', event => {
        const opt = event.target.closest('[data-field-option]');
        if (!opt) return;
        const val = opt.dataset.fieldOption;
        input.value = val;
        this.dateValues[field] = val;
        this.#setMenuOpen(field, false);
        this.#renderSummaryAndTable();
        input.focus();
      });
    }
  }

  #isCompleteOrEmpty(field, rawValue) {
    if (rawValue === '') return true;
    if (rawValue === '0') return false;
    if (field === 'year') return rawValue.length === 4;
    return true;
  }

  #setDateInputs({ day = '', month = '', year = '' }) {
    this.dateValues = { day, month, year };
    this.fieldEls.day.input.value = day;
    this.fieldEls.month.input.value = month;
    this.fieldEls.year.input.value = year;
  }

  #setMenuOpen(field, open) {
    const { input, menu } = this.fieldEls[field];
    menu.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
  }

  #closeAllMenus() {
    for (const field of DATE_FIELDS) {
      this.#setMenuOpen(field, false);
    }
  }

  #renderMenu(field, filterByInput) {
    const { input, menu } = this.fieldEls[field];
    const options = this.fieldOptions[field]();
    const typed = input.value.trim();
    const filtered =
      filterByInput && typed
        ? options.filter(opt => opt.includes(typed) || String(Number(opt)).includes(typed))
        : options;

    if (filtered.length === 0) {
      menu.replaceChildren(
        createElement('p', { className: 'revenue-combobox__empty', text: 'Không khớp' })
      );
      return;
    }

    const activeNum = typed ? Number(typed) : null;
    const buttons = filtered.map(val => {
      const isSelected = activeNum !== null && Number(val) === activeNum;
      return createElement('button', {
        className: `revenue-combobox__option${isSelected ? ' revenue-combobox__option--active' : ''}`,
        text: val,
        attrs: { type: 'button', role: 'option', 'aria-selected': String(isSelected) },
        dataset: { fieldOption: val },
      });
    });

    menu.replaceChildren(...buttons);
  }

  #renderSummaryAndTable() {
    const { orders, orderCount, totalRevenue } = this.revenueService.summarize({
      day: this.dateValues.day,
      month: this.dateValues.month,
      year: this.dateValues.year,
      query: this.searchQuery,
    });

    this.totalEl.textContent = formatCurrency(totalRevenue);
    this.countEl.textContent = String(orderCount);

    if (orders.length === 0) {
      this.containerEl.replaceChildren(
        createElement('p', {
          className: 'empty-state',
          text: 'Chưa có đơn hàng giao thành công khớp điều kiện tìm kiếm hoặc thời gian.',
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
        createElement('td', {
          className: 'data-table__price data-table__th-right',
          text: order.formattedTotal,
        }),
      ])
    );

    const table = createElement('div', { className: 'table-wrap' }, [
      createElement('table', { className: 'data-table' }, [
        createElement('thead', {}, [
          createElement('tr', {}, [
            createElement('th', { text: 'Mã đơn' }),
            createElement('th', { text: 'Khách hàng' }),
            createElement('th', { text: 'Sản phẩm' }),
            createElement('th', { className: 'data-table__th-right', text: 'Doanh thu' }),
          ]),
        ]),
        createElement('tbody', {}, rows),
      ]),
    ]);

    this.containerEl.replaceChildren(table);
  }
}
