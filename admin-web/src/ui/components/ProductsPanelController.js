import { BaseComponent } from '../../core/BaseComponent.js';
import { PRODUCT_GROUPS, PRODUCT_GROUP_LABELS } from '../../domain/models/AdminProduct.js';
import {
  CATEGORY_TYPES,
  CATEGORY_TYPE_LABELS,
} from '../../domain/repositories/AdminCategoryRepository.js';
import { createElement, renderFilterChips } from '../../utils/dom.js';
import { convertImageFileToWebp } from '../../utils/image.js';

function createImagePlaceholderIcon(size = 20) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(svgNS, 'rect');
  rect.setAttribute('x', '3');
  rect.setAttribute('y', '4');
  rect.setAttribute('width', '18');
  rect.setAttribute('height', '16');
  rect.setAttribute('rx', '2');

  const circle = document.createElementNS(svgNS, 'circle');
  circle.setAttribute('cx', '8.5');
  circle.setAttribute('cy', '9.5');
  circle.setAttribute('r', '1.5');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'm21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19');

  svg.append(rect, circle, path);
  return svg;
}

function createUploadIcon(size = 24) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const tray = document.createElementNS(svgNS, 'path');
  tray.setAttribute('d', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4');

  const arrow = document.createElementNS(svgNS, 'polyline');
  arrow.setAttribute('points', '17 8 12 3 7 8');

  const stem = document.createElementNS(svgNS, 'line');
  stem.setAttribute('x1', '12');
  stem.setAttribute('y1', '3');
  stem.setAttribute('x2', '12');
  stem.setAttribute('y2', '15');

  svg.append(tray, arrow, stem);
  return svg;
}

/**
 * ProductsPanelController — Quản lý danh mục sản phẩm và danh sách Dịp tặng / Xuất xứ.
 */
export class ProductsPanelController extends BaseComponent {
  /**
   * @param {HTMLElement} panelElement
   * @param {object} deps
   * @param {import('../../domain/services/AdminProductService.js').AdminProductService} deps.productService
   * @param {import('../../domain/services/AdminCategoryService.js').AdminCategoryService} deps.categoryService
   * @param {import('./ModalController.js').ModalController} deps.modal
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(panelElement, { productService, categoryService, modal, toast, eventBus }) {
    super(panelElement);
    this.productService = productService;
    this.categoryService = categoryService;
    this.modal = modal;
    this.toast = toast;

    this.activeGroup = 'all';
    this.searchQuery = '';

    this.manageCategoriesBtn = this.$('[data-category-manage]');
    this.addBtn = this.$('[data-product-add]');
    this.filtersEl = this.$('[data-product-filters]');
    this.searchInput = this.$('[data-product-search]');
    this.containerEl = this.$('[data-products-container]');

    if (this.manageCategoriesBtn) {
      this.listen(this.manageCategoriesBtn, 'click', () => this.#openCategoryManagerModal());
    }
    this.listen(this.addBtn, 'click', () => this.#openFormModal(null));

    this.listen(this.filtersEl, 'click', event => {
      const chip = event.target.closest('[data-filter-value]');
      if (!chip) return;
      this.activeGroup = chip.dataset.filterValue;
      this.render();
    });

    this.listen(this.searchInput, 'input', () => {
      this.searchQuery = this.searchInput.value;
      this.#renderTable();
    });

    this.listen(this.containerEl, 'click', event => {
      const editBtn = event.target.closest('[data-product-edit]');
      if (editBtn) {
        const product = this.productService.getProductById(Number(editBtn.dataset.productEdit));
        if (product) this.#openFormModal(product);
        return;
      }

      const deleteBtn = event.target.closest('[data-product-delete]');
      if (deleteBtn) {
        const product = this.productService.getProductById(Number(deleteBtn.dataset.productDelete));
        if (product) this.#openDeleteModal(product);
      }
    });

    this.registerCleanup(eventBus.on('products:changed', () => this.render()));
    this.render();
  }

  render() {
    const counts = this.productService.getGroupCounts();
    renderFilterChips(
      this.filtersEl,
      [
        { value: 'all', label: `Tất cả (${counts.all})` },
        {
          value: PRODUCT_GROUPS.BASKETS,
          label: `${PRODUCT_GROUP_LABELS[PRODUCT_GROUPS.BASKETS]} (${counts[PRODUCT_GROUPS.BASKETS]})`,
        },
        {
          value: PRODUCT_GROUPS.BOXES,
          label: `${PRODUCT_GROUP_LABELS[PRODUCT_GROUPS.BOXES]} (${counts[PRODUCT_GROUPS.BOXES]})`,
        },
        {
          value: PRODUCT_GROUPS.FRUITS,
          label: `${PRODUCT_GROUP_LABELS[PRODUCT_GROUPS.FRUITS]} (${counts[PRODUCT_GROUPS.FRUITS]})`,
        },
      ],
      this.activeGroup
    );
    this.#renderTable();
  }

  #renderTable() {
    const products = this.productService.listProducts({
      group: this.activeGroup,
      query: this.searchQuery,
    });

    if (products.length === 0) {
      this.containerEl.replaceChildren(
        createElement('p', {
          className: 'empty-state',
          text: 'Chưa có sản phẩm phù hợp với từ khóa hiện tại.',
        })
      );
      return;
    }

    const rows = products.map(product =>
      createElement('tr', {}, [
        createElement('td', {}, [
          createElement('div', { className: 'product-cell' }, [
            product.image
              ? createElement('img', {
                  className: 'product-thumb',
                  attrs: { src: product.image, alt: product.name, loading: 'lazy' },
                })
              : createElement('span', { className: 'product-thumb product-thumb--empty' }, [
                  createImagePlaceholderIcon(18),
                ]),
            createElement('div', {}, [
              createElement('span', { className: 'data-table__primary', text: product.name }),
              createElement('span', {
                className: 'data-table__secondary',
                text: `${product.groupLabel} · ${product.category}`,
              }),
            ]),
          ]),
        ]),
        createElement('td', { className: 'data-table__price', text: product.formattedPrice }),
        createElement('td', { text: product.description || '—' }),
        createElement('td', {}, [
          createElement('span', {
            className: product.active ? 'badge badge--approved' : 'badge badge--muted',
            text: product.statusLabel,
          }),
        ]),
        createElement('td', {}, [
          createElement('div', { className: 'data-table__actions' }, [
            createElement('button', {
              className: 'button button--secondary button--compact',
              text: 'Sửa',
              attrs: { type: 'button' },
              dataset: { productEdit: String(product.id) },
            }),
            createElement('button', {
              className: 'button button--ghost-danger button--compact',
              text: 'Xóa',
              attrs: { type: 'button' },
              dataset: { productDelete: String(product.id) },
            }),
          ]),
        ]),
      ])
    );

    const table = createElement('div', { className: 'table-wrap' }, [
      createElement('table', { className: 'data-table' }, [
        createElement('thead', {}, [
          createElement('tr', {}, [
            createElement('th', { text: 'Sản phẩm' }),
            createElement('th', { text: 'Giá bán' }),
            createElement('th', { text: 'Mô tả' }),
            createElement('th', { text: 'Trạng thái' }),
            createElement('th', { className: 'data-table__th-right', text: 'Thao tác' }),
          ]),
        ]),
        createElement('tbody', {}, rows),
      ]),
    ]);

    this.containerEl.replaceChildren(table);
  }

  /**
   * Tạo combo box Dịp tặng / Xuất xứ cho phép vừa chọn từ danh sách vừa gõ mới.
   * @param {string} initialValue
   * @param {'baskets' | 'boxes' | 'fruits'} initialGroup
   */
  #createCategoryCombobox(initialValue, initialGroup) {
    let currentGroup = initialGroup;

    const input = createElement('input', {
      className: 'category-combobox__input',
      attrs: {
        type: 'text',
        name: 'category',
        id: 'prod-category',
        required: true,
        autocomplete: 'off',
        value: initialValue,
        placeholder: 'Chọn hoặc nhập...',
      },
      dataset: { productCategoryInput: '' },
    });

    const toggleBtn = createElement('button', {
      className: 'category-combobox__toggle',
      text: '▾',
      attrs: { type: 'button', 'aria-label': 'Mở danh sách dịp tặng / xuất xứ' },
      dataset: { productCategoryToggle: '' },
    });

    const menuEl = createElement('div', {
      className: 'category-combobox__menu',
      attrs: { role: 'listbox', hidden: true },
      dataset: { productCategoryMenu: '' },
    });

    const renderOptions = () => {
      const labels = this.categoryService.listLabelsForGroup(currentGroup);
      if (labels.length === 0) {
        menuEl.replaceChildren(
          createElement('p', {
            className: 'category-combobox__option',
            text: 'Chưa có mục nào, hãy nhập trực tiếp.',
          })
        );
        return;
      }

      const nodes = labels.map(label => {
        const isActive = label.toLowerCase() === input.value.trim().toLowerCase();
        const optBtn = createElement('button', {
          className: `category-combobox__option${isActive ? ' category-combobox__option--active' : ''}`,
          text: label,
          attrs: { type: 'button', role: 'option' },
          dataset: { categoryOption: label },
        });
        optBtn.addEventListener('click', () => {
          input.value = label;
          setOpen(false);
          input.focus();
        });
        return optBtn;
      });
      menuEl.replaceChildren(...nodes);
    };

    const setOpen = open => {
      if (open) renderOptions();
      menuEl.hidden = !open;
    };

    toggleBtn.addEventListener('click', () => setOpen(menuEl.hidden));
    input.addEventListener('input', () => {
      if (!menuEl.hidden) renderOptions();
    });

    const root = createElement('div', { className: 'category-combobox' }, [
      createElement('div', { className: 'category-combobox__control' }, [input, toggleBtn]),
      menuEl,
    ]);

    return {
      root,
      input,
      contains: target => root.contains(target),
      close: () => setOpen(false),
      setGroup: nextGroup => {
        currentGroup = nextGroup;
        if (!menuEl.hidden) renderOptions();
      },
    };
  }

  /**
   * @param {import('../../domain/models/AdminProduct.js').AdminProduct | null} product
   */
  #openFormModal(product) {
    const isEdit = Boolean(product);
    const initialGroup = product?.group || PRODUCT_GROUPS.BASKETS;

    const groupSelect = createElement(
      'select',
      { className: 'field__control', attrs: { name: 'group', id: 'prod-group' } },
      Object.entries(PRODUCT_GROUP_LABELS).map(([value, label]) =>
        createElement('option', {
          text: label,
          attrs: { value, selected: value === initialGroup },
        })
      )
    );

    const nameInput = createElement('input', {
      className: 'field__control',
      attrs: {
        type: 'text',
        name: 'name',
        id: 'prod-name',
        required: true,
        value: product?.name || '',
        placeholder: 'Ví dụ: Giỏ Hồng Ngọc',
      },
    });

    const categoryCombobox = this.#createCategoryCombobox(product?.category || '', initialGroup);

    groupSelect.addEventListener('change', () => {
      categoryCombobox.setGroup(/** @type {any} */ (groupSelect.value));
    });

    const priceInput = createElement('input', {
      className: 'field__control',
      attrs: {
        type: 'number',
        name: 'price',
        id: 'prod-price',
        min: '1000',
        step: '1000',
        required: true,
        value: product ? String(product.price) : '',
        placeholder: '950000',
      },
    });

    const statusSelect = createElement(
      'select',
      {
        className: 'field__control',
        attrs: { name: 'active', id: 'prod-active' },
      },
      [
        createElement('option', {
          text: 'Đang bán',
          attrs: { value: 'true', selected: product?.active !== false },
        }),
        createElement('option', {
          text: 'Tạm ẩn',
          attrs: { value: 'false', selected: product?.active === false },
        }),
      ]
    );

    const descInput = createElement('textarea', {
      className: 'field__control',
      attrs: {
        name: 'description',
        id: 'prod-desc',
        placeholder: 'Thành phần trái cây, cách gói nơ hoặc hương vị...',
      },
    });
    descInput.value = product?.description || '';

    let currentImage = product?.image || '';
    const mediaBox = createElement('span', {
      className: 'product-image-picker__media',
      dataset: { productImagePreview: '' },
    });
    const overlayEl = createElement(
      'span',
      {
        className: 'product-image-picker__overlay',
        attrs: { 'aria-hidden': 'true' },
        dataset: { productImageOverlay: '' },
      },
      [createUploadIcon(24)]
    );
    const pickerBtn = createElement(
      'button',
      {
        className: 'product-image-picker',
        attrs: {
          type: 'button',
          'aria-label': 'Tải ảnh sản phẩm lên',
          title: 'Tải ảnh sản phẩm lên',
        },
        dataset: { productImagePick: '' },
      },
      [mediaBox, overlayEl]
    );
    const fileInput = createElement('input', {
      attrs: {
        type: 'file',
        id: 'prod-image',
        accept: '.webp,image/webp,image/png,image/jpeg,image/*',
        hidden: true,
      },
      dataset: { productImageInput: '' },
    });

    const renderPreview = () => {
      if (currentImage) {
        mediaBox.replaceChildren(
          createElement('img', {
            className: 'product-image-picker__img',
            attrs: { src: currentImage, alt: product?.name || 'Ảnh sản phẩm' },
          })
        );
      } else {
        mediaBox.replaceChildren(createImagePlaceholderIcon(30));
      }
    };
    renderPreview();

    pickerBtn.addEventListener('click', () => fileInput.click());

    const submitBtn = createElement('button', {
      className: 'button',
      text: isEdit ? 'Lưu thay đổi' : 'Thêm sản phẩm',
      attrs: { type: 'submit' },
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      submitBtn.disabled = true;
      pickerBtn.disabled = true;
      try {
        currentImage = await convertImageFileToWebp(file);
        renderPreview();
        this.toast.show('Đã tải ảnh WebP');
      } catch (error) {
        this.toast.show(error instanceof Error ? error.message : 'Không thể tải ảnh lên.');
      } finally {
        fileInput.value = '';
        submitBtn.disabled = false;
        pickerBtn.disabled = false;
      }
    });

    const cancelBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Hủy',
      attrs: { type: 'button' },
    });
    cancelBtn.addEventListener('click', () => this.modal.close());

    const form = createElement('form', { className: 'admin-form' }, [
      createElement('div', { className: 'product-form__hero' }, [
        createElement('div', { className: 'product-form__media' }, [pickerBtn, fileInput]),
        createElement('div', { className: 'product-form__summary' }, [
          createElement('div', { className: 'field' }, [
            createElement('label', {
              className: 'field__label',
              text: 'Tên sản phẩm',
              attrs: { for: 'prod-name' },
            }),
            nameInput,
          ]),
          createElement('div', { className: 'admin-form__row' }, [
            createElement('div', { className: 'field' }, [
              createElement('label', {
                className: 'field__label',
                text: 'Nhóm sản phẩm',
                attrs: { for: 'prod-group' },
              }),
              groupSelect,
            ]),
            createElement('div', { className: 'field' }, [
              createElement('label', {
                className: 'field__label',
                text: 'Trạng thái',
                attrs: { for: 'prod-active' },
              }),
              statusSelect,
            ]),
          ]),
        ]),
      ]),
      createElement('div', { className: 'admin-form__row' }, [
        createElement('div', { className: 'field' }, [
          createElement('label', {
            className: 'field__label',
            text: 'Dịp tặng / Xuất xứ',
            attrs: { for: 'prod-category' },
          }),
          categoryCombobox.root,
        ]),
        createElement('div', { className: 'field' }, [
          createElement('label', {
            className: 'field__label',
            text: 'Giá bán (VNĐ)',
            attrs: { for: 'prod-price' },
          }),
          priceInput,
        ]),
      ]),
      createElement('div', { className: 'field' }, [
        createElement('label', {
          className: 'field__label',
          text: 'Mô tả ngắn',
          attrs: { for: 'prod-desc' },
        }),
        descInput,
      ]),
      createElement('div', { className: 'admin-form__actions' }, [cancelBtn, submitBtn]),
    ]);

    form.addEventListener('click', event => {
      if (!categoryCombobox.contains(/** @type {Node} */ (event.target))) {
        categoryCombobox.close();
      }
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      submitBtn.disabled = true;
      const result = await this.productService.saveProduct({
        id: product?.id,
        group: groupSelect.value,
        name: nameInput.value,
        category: categoryCombobox.input.value,
        price: Number(priceInput.value),
        description: descInput.value,
        image: currentImage,
        active: statusSelect.value === 'true',
      });
      submitBtn.disabled = false;
      if (!result.ok) {
        this.toast.show(result.errorMessage);
        return;
      }
      await this.categoryService.ensureForGroup(
        categoryCombobox.input.value,
        /** @type {any} */ (groupSelect.value)
      );
      this.modal.close();
      this.toast.show(result.isNew ? 'Đã thêm sản phẩm mới' : 'Đã cập nhật sản phẩm');
    });

    this.modal.openWith(isEdit ? `Sửa · ${product.name}` : 'Thêm sản phẩm mới', [form], 'wide');
  }

  #openCategoryManagerModal() {
    let activeTypeFilter = 'all';

    const labelInput = createElement('input', {
      className: 'field__control',
      attrs: {
        type: 'text',
        placeholder: 'Nhập tên dịp tặng hoặc xuất xứ mới...',
        'aria-label': 'Tên dịp tặng hoặc xuất xứ mới',
      },
      dataset: { categoryNewInput: '' },
    });

    const typeSelect = createElement(
      'select',
      {
        className: 'field__control',
        attrs: { 'aria-label': 'Loại danh mục' },
        dataset: { categoryNewType: '' },
      },
      Object.entries(CATEGORY_TYPE_LABELS).map(([value, label]) =>
        createElement('option', { text: label, attrs: { value } })
      )
    );

    const addForm = createElement('form', { className: 'category-manager__form' }, [
      labelInput,
      typeSelect,
      createElement('button', {
        className: 'button button--compact',
        text: '+ Thêm',
        attrs: { type: 'submit' },
        dataset: { categoryNewSubmit: '' },
      }),
    ]);

    const filtersEl = createElement('div', { className: 'toolbar__chips' });
    const listEl = createElement('div', {
      className: 'category-manager__list',
      dataset: { categoryManagerList: '' },
    });

    const renderManager = () => {
      const all = this.categoryService.listAll();
      renderFilterChips(
        filtersEl,
        [
          { value: 'all', label: `Tất cả (${all.length})` },
          {
            value: CATEGORY_TYPES.OCCASION,
            label: `${CATEGORY_TYPE_LABELS[CATEGORY_TYPES.OCCASION]} (${all.filter(c => c.type === CATEGORY_TYPES.OCCASION).length})`,
          },
          {
            value: CATEGORY_TYPES.ORIGIN,
            label: `${CATEGORY_TYPE_LABELS[CATEGORY_TYPES.ORIGIN]} (${all.filter(c => c.type === CATEGORY_TYPES.ORIGIN).length})`,
          },
        ],
        activeTypeFilter
      );

      const visible = all.filter(
        item => activeTypeFilter === 'all' || item.type === activeTypeFilter
      );

      if (visible.length === 0) {
        listEl.replaceChildren(
          createElement('p', {
            className: 'empty-state',
            text: 'Chưa có mục nào.',
          })
        );
        return;
      }

      const rows = visible.map(item =>
        createElement('div', { className: 'category-manager__item' }, [
          createElement('div', { className: 'category-manager__info' }, [
            createElement('span', { className: 'category-manager__name', text: item.label }),
            createElement('span', {
              className:
                item.type === CATEGORY_TYPES.ORIGIN ? 'badge badge--approved' : 'badge badge--delivered',
              text: CATEGORY_TYPE_LABELS[item.type],
            }),
          ]),
          createElement('button', {
            className: 'button button--ghost-danger button--compact',
            text: 'Xóa',
            attrs: { type: 'button' },
            dataset: { categoryDelete: item.id },
          }),
        ])
      );
      listEl.replaceChildren(...rows);
    };

    filtersEl.addEventListener('click', event => {
      const chip = /** @type {HTMLElement} */ (event.target).closest('[data-filter-value]');
      if (!chip) return;
      activeTypeFilter = chip.dataset.filterValue;
      renderManager();
    });

    addForm.addEventListener('submit', async event => {
      event.preventDefault();
      const result = await this.categoryService.addCategory({
        label: labelInput.value,
        type: /** @type {any} */ (typeSelect.value),
      });
      if (!result.ok) {
        this.toast.show(result.errorMessage);
        labelInput.focus();
        return;
      }
      labelInput.value = '';
      renderManager();
      this.toast.show(`Đã thêm "${result.category.label}"`);
    });

    listEl.addEventListener('click', async event => {
      const delBtn = /** @type {HTMLElement} */ (event.target).closest('[data-category-delete]');
      if (!delBtn) return;
      await this.categoryService.deleteCategory(delBtn.dataset.categoryDelete);
      renderManager();
      this.toast.show('Đã xóa khỏi danh sách');
    });

    const closeBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Đóng',
      attrs: { type: 'button' },
    });
    closeBtn.addEventListener('click', () => this.modal.close());

    renderManager();

    this.modal.openWith(
      'Dịp tặng / Xuất xứ',
      [
        createElement('div', { className: 'category-manager' }, [
          addForm,
          filtersEl,
          listEl,
          createElement('div', { className: 'admin-form__actions' }, [closeBtn]),
        ]),
      ],
      'wide'
    );
    labelInput.focus();
  }

  #openDeleteModal(product) {
    const cancelBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Giữ lại',
      attrs: { type: 'button' },
    });
    const confirmBtn = createElement('button', {
      className: 'button',
      text: 'Xóa sản phẩm',
      attrs: { type: 'button' },
    });

    cancelBtn.addEventListener('click', () => this.modal.close());
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      await this.productService.deleteProduct(product.id);
      confirmBtn.disabled = false;
      this.modal.close();
      this.toast.show(`Đã xóa ${product.name}`);
    });

    this.modal.openWith('Xác nhận xóa', [
      createElement('p', {
        text: `Bạn có chắc muốn xóa "${product.name}" khỏi danh sách?`,
      }),
      createElement('div', { className: 'admin-form__actions' }, [cancelBtn, confirmBtn]),
    ]);
  }
}
