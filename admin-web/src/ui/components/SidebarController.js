import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * SidebarController — Điều hướng danh sách các mục bên trái,
 * khi bấm mục nào chỉ hiển thị nội dung của mục đó ở bên phải.
 */
export class SidebarController extends BaseComponent {
  /**
   * @param {HTMLElement} shellElement
   * @param {object} deps
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(shellElement, { eventBus }) {
    super(shellElement);
    this.eventBus = eventBus;

    this.sidebar = this.$('[data-sidebar]');
    this.backdrop = this.$('[data-sidebar-backdrop]');
    this.toggleBtn = this.$('[data-sidebar-toggle]');
    this.closeBtn = this.$('[data-sidebar-close]');
    this.navButtons = this.$$('[data-section-target]');
    this.panels = this.$$('[data-section]');

    for (const btn of this.navButtons) {
      this.listen(btn, 'click', () => {
        const target = btn.dataset.sectionTarget;
        this.activate(target);
        this.#setDrawerOpen(false);
      });
    }

    if (this.toggleBtn) {
      this.listen(this.toggleBtn, 'click', () => {
        const isOpen = this.sidebar.classList.contains('sidebar--open');
        this.#setDrawerOpen(!isOpen);
      });
    }

    if (this.closeBtn) {
      this.listen(this.closeBtn, 'click', () => this.#setDrawerOpen(false));
    }

    if (this.backdrop) {
      this.listen(this.backdrop, 'click', () => this.#setDrawerOpen(false));
    }

    this.listen(window, 'keydown', event => {
      if (event.key === 'Escape') {
        this.#setDrawerOpen(false);
      }
    });

    this.listen(window, 'hashchange', () => {
      const hashKey = window.location.hash.replace('#', '');
      if (this.#hasSection(hashKey)) {
        this.activate(hashKey, { syncHash: false });
      }
    });

    const initialHash = window.location.hash.replace('#', '');
    const initialSection = this.#hasSection(initialHash) ? initialHash : 'orders';
    this.activate(initialSection, { syncHash: false });
  }

  /**
   * Kích hoạt một mục bên trái và hiện panel tương ứng bên phải.
   * @param {string} sectionKey
   * @param {object} [options]
   * @param {boolean} [options.syncHash=true]
   */
  activate(sectionKey, { syncHash = true } = {}) {
    if (!this.#hasSection(sectionKey)) return;

    for (const btn of this.navButtons) {
      const isActive = btn.dataset.sectionTarget === sectionKey;
      btn.classList.toggle('sidebar__item--active', isActive);
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }

    for (const panel of this.panels) {
      panel.hidden = panel.dataset.section !== sectionKey;
    }

    if (syncHash && window.location.hash !== `#${sectionKey}`) {
      history.replaceState(null, '', `#${sectionKey}`);
    }

    this.eventBus.emit('navigation:changed', { sectionKey });
  }

  #hasSection(sectionKey) {
    return this.panels.some(panel => panel.dataset.section === sectionKey);
  }

  #setDrawerOpen(open) {
    this.sidebar.classList.toggle('sidebar--open', open);
    if (this.backdrop) {
      this.backdrop.classList.toggle('sidebar-backdrop--visible', open);
    }
    if (this.toggleBtn) {
      this.toggleBtn.setAttribute('aria-expanded', String(open));
    }
  }
}
