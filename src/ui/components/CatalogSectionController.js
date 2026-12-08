import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';
import { renderProductCard } from './ProductCardView.js';

/**
 * CatalogSectionController — Bộ điều khiển khu vực danh mục sản phẩm tái sử dụng.
 * Có thể khởi tạo cho bất kỳ danh mục nào (Giỏ quà tặng, Trái cây nhập khẩu, v.v.)
 * mà không cần lặp lại mã hay phụ thuộc ID nối chuỗi.
 */
export class CatalogSectionController extends BaseComponent {
  /**
   * @param {HTMLElement} sectionElement
   * @param {object} config
   * @param {'baskets' | 'fruits'} config.collectionKey
   * @param {ReadonlyArray<{ value: string, label: string, predicate: Function }>} config.budgetFilters
   * @param {import('../../domain/repositories/CatalogRepository.js').CatalogRepository} config.catalogRepository
   * @param {import('../../domain/services/CatalogFilterService.js').CatalogFilterService} config.filterService
   * @param {import('../../core/EventBus.js').EventBus} config.eventBus
   */
  constructor(
    sectionElement,
    { collectionKey, budgetFilters, catalogRepository, filterService, eventBus }
  ) {
    super(sectionElement);
    this.collectionKey = collectionKey;
    this.budgetFilters = budgetFilters;
    this.catalogRepository = catalogRepository;
    this.filterService = filterService;
    this.eventBus = eventBus;

    this.items = this.catalogRepository.getCollection(collectionKey);
    this.categories = this.catalogRepository.getCategories(collectionKey);

    this.currentPage = 1;
    this.activeCategory = 'Tất cả';
    this.categoriesExpanded = false;
    this.phoneMedia = window.matchMedia('(max-width: 699px)');

    this.titleEl = this.$('[data-catalog-title]');
    this.categoriesBoxEl = this.$('[data-catalog-categories]');
    this.chipsEl = this.$('[data-catalog-chips]');
    this.chipsToggleBtn = this.$('[data-catalog-chips-toggle]');
    this.searchEl = this.$('[data-catalog-search]');
    this.budgetEl = this.$('[data-catalog-budget]');
    this.gridEl = this.$('[data-catalog-grid]');
    this.prevBtn = this.$('[data-catalog-prev]');
    this.nextBtn = this.$('[data-catalog-next]');
    this.emptyEl = this.$('[data-catalog-empty]');
    this.pagerEl = this.$('[data-catalog-pager]');
    this.pageStatusEl = this.$('[data-catalog-status]');

    this.#renderCategoryChips();
    this.#renderBudgetOptions();
    this.#bindEvents();
    this.registerCleanup(
      this.eventBus.on('catalog:updated', () => {
        this.items = this.catalogRepository.getCollection(this.collectionKey);
        this.categories = this.catalogRepository.getCategories(this.collectionKey);
        if (!this.categories.includes(this.activeCategory)) {
          this.activeCategory = 'Tất cả';
        }
        this.#renderCategoryChips();
        this.render();
      })
    );
    this.render();
  }

  resetToFirstPage() {
    this.currentPage = 1;
    this.render();
  }

  render() {
    const selectedBudgetValue = this.budgetEl ? this.budgetEl.value : 'all';
    const budgetOption =
      this.budgetFilters.find(opt => opt.value === selectedBudgetValue) ||
      this.budgetFilters[0];

    const pageSize = this.phoneMedia.matches ? 4 : 8;
    const result = this.filterService.filterAndPaginate({
      items: this.items,
      searchQuery: this.searchEl ? this.searchEl.value : '',
      category: this.activeCategory,
      budgetPredicate: budgetOption ? budgetOption.predicate : () => true,
      page: this.currentPage,
      pageSize,
    });

    this.currentPage = result.currentPage;

    const cards = result.pageItems.map(product =>
      renderProductCard(product, selected => {
        this.eventBus.emit('ui:open-product', { product: selected });
      })
    );
    this.gridEl.replaceChildren(...cards);

    const hidePagination = result.pageCount < 2;
    this.pagerEl.hidden = hidePagination;
    this.prevBtn.hidden = hidePagination;
    this.nextBtn.hidden = hidePagination;

    this.prevBtn.disabled = !result.hasPrevious;
    this.nextBtn.disabled = !result.hasNext;
    this.pageStatusEl.textContent = result.pageCount
      ? `Trang ${result.currentPage}/${result.pageCount}`
      : '';
    this.emptyEl.hidden = result.totalItems > 0;
  }

  #renderCategoryChips() {
    const chipButtons = this.categories.map(label => {
      const isSelected = label === this.activeCategory;
      const chip = createElement('button', {
        className: `chip${isSelected ? ' chip--active' : ''}`,
        text: label,
        attrs: {
          type: 'button',
          'aria-pressed': String(isSelected),
        },
      });

      this.listen(chip, 'click', () => {
        this.activeCategory = label;
        for (const sibling of this.chipsEl.children) {
          const active = sibling === chip;
          sibling.classList.toggle('chip--active', active);
          sibling.setAttribute('aria-pressed', String(active));
        }
        if (this.categoriesExpanded) {
          this.#setCategoriesExpanded(false);
          this.chipsEl.scrollTop = Math.max(0, chip.offsetTop - 2);
        }
        this.resetToFirstPage();
      });

      return chip;
    });

    this.chipsEl.replaceChildren(...chipButtons);
    this.#bindCategoryOverflow();
  }

  #bindCategoryOverflow() {
    if (!this.categoriesBoxEl || !this.chipsToggleBtn) return;

    const updateOverflowState = () => {
      const firstChip = this.chipsEl.firstElementChild;
      const singleRowLimit = firstChip ? firstChip.offsetHeight + 10 : 48;
      const hasOverflow = this.chipsEl.scrollHeight > singleRowLimit;

      this.chipsToggleBtn.hidden = !hasOverflow;
      if (!hasOverflow && this.categoriesExpanded) {
        this.#setCategoriesExpanded(false);
      }
    };

    if (!this._overflowBound) {
      this._overflowBound = true;
      this.listen(this.chipsToggleBtn, 'click', () => {
        this.#setCategoriesExpanded(!this.categoriesExpanded);
      });
      if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(updateOverflowState);
        observer.observe(this.chipsEl);
        this.registerCleanup(() => observer.disconnect());
      }
    }

    updateOverflowState();
  }

  /**
   * @param {boolean} expanded
   */
  #setCategoriesExpanded(expanded) {
    this.categoriesExpanded = expanded;
    this.categoriesBoxEl.classList.toggle('filter-bar__categories--expanded', expanded);
    this.chipsToggleBtn.setAttribute('aria-expanded', String(expanded));
    this.chipsToggleBtn.setAttribute(
      'aria-label',
      expanded ? 'Thu gọn nhãn phân loại' : 'Hiện thêm nhãn phân loại'
    );
    this.chipsToggleBtn.title = expanded ? 'Thu gọn nhãn' : 'Xem thêm nhãn';
  }

  #renderBudgetOptions() {
    if (!this.budgetEl) return;
    const options = this.budgetFilters.map(filter =>
      createElement('option', {
        text: filter.label,
        attrs: { value: filter.value },
      })
    );
    this.budgetEl.replaceChildren(...options);
  }

  #bindEvents() {
    if (this.searchEl) {
      this.listen(this.searchEl, 'input', () => this.resetToFirstPage());
    }
    if (this.budgetEl) {
      this.listen(this.budgetEl, 'change', () => this.resetToFirstPage());
    }
    this.listen(this.phoneMedia, 'change', () => this.resetToFirstPage());

    this.listen(this.prevBtn, 'click', () => this.#stepPage(-1, this.prevBtn));
    this.listen(this.nextBtn, 'click', () => this.#stepPage(1, this.nextBtn));
  }

  /**
   * @param {number} delta
   * @param {HTMLButtonElement} triggerButton
   */
  #stepPage(delta, triggerButton) {
    this.currentPage += delta;
    this.render();
    if (triggerButton?.disabled && this.titleEl) {
      this.titleEl.focus({ preventScroll: true });
    }
  }
}
