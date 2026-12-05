import { BaseComponent } from '../../core/BaseComponent.js';

/**
 * HeaderController — Quản lý thanh điều hướng đầu trang:
 * - Đồng bộ chiều cao thực tế vào biến CSS --header-height
 * - Mở/đóng menu điều hướng trên thiết bị di động
 * - Cập nhật số lượng giỏ hàng & mở các hộp thoại Giỏ hàng / Tài khoản
 */
export class HeaderController extends BaseComponent {
  /**
   * @param {HTMLElement} headerElement
   * @param {object} deps
   * @param {import('../../domain/services/CartService.js').CartService} deps.cartService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(headerElement, { cartService, eventBus }) {
    super(headerElement);
    this.cartService = cartService;
    this.eventBus = eventBus;

    this.menuBtn = this.$('[data-nav-toggle]');
    this.nav = this.$('[data-main-nav]');
    this.cartBtn = this.$('[data-cart-open]');
    this.cartBadge = this.$('[data-cart-badge]');
    this.accountBtn = this.$('[data-account-open]');

    this.#bindMenuEvents();
    this.#bindActionEvents();
    this.#observeHeaderHeight();
    this.updateCartBadge(this.cartService.totalCount);

    this.registerCleanup(
      this.eventBus.on('cart:updated', ({ totalCount }) => {
        this.updateCartBadge(totalCount);
      })
    );
  }

  /**
   * @param {boolean} isOpen
   */
  setMenuOpen(isOpen) {
    if (!this.menuBtn || !this.nav) return;
    this.menuBtn.setAttribute('aria-expanded', String(isOpen));
    this.menuBtn.setAttribute(
      'aria-label',
      isOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'
    );
    this.nav.classList.toggle('header__nav--open', isOpen);
  }

  /**
   * @param {number} count
   */
  updateCartBadge(count) {
    if (this.cartBadge) {
      this.cartBadge.textContent = String(Math.min(count, 99));
    }
    if (this.cartBtn) {
      this.cartBtn.setAttribute('aria-label', `Giỏ hàng, ${count} sản phẩm`);
    }
  }

  #bindMenuEvents() {
    if (!this.menuBtn || !this.nav) return;

    this.listen(this.menuBtn, 'click', () => {
      const currentlyOpen = this.menuBtn.getAttribute('aria-expanded') === 'true';
      this.setMenuOpen(!currentlyOpen);
    });

    this.listen(document, 'click', event => {
      const target = /** @type {Element} */ (event.target);
      const clickedToggle = this.menuBtn.contains(target);
      const clickedInsideNav = this.nav.contains(target);
      const clickedLink = Boolean(target.closest('a'));

      if (!clickedToggle && (!clickedInsideNav || clickedLink)) {
        this.setMenuOpen(false);
      }
    });

    this.listen(document, 'keydown', event => {
      if (event.key === 'Escape' && this.menuBtn.getAttribute('aria-expanded') === 'true') {
        this.setMenuOpen(false);
        this.menuBtn.focus();
      }
    });

    const mobileMedia = window.matchMedia('(max-width: 760px)');
    this.listen(mobileMedia, 'change', () => this.setMenuOpen(false));
  }

  #bindActionEvents() {
    if (this.cartBtn) {
      this.listen(this.cartBtn, 'click', () => {
        this.eventBus.emit('ui:open-cart');
      });
    }
    if (this.accountBtn) {
      this.listen(this.accountBtn, 'click', () => {
        this.eventBus.emit('ui:open-account');
      });
    }
  }

  #observeHeaderHeight() {
    const syncHeight = () => {
      document.documentElement.style.setProperty(
        '--header-height',
        `${this.root.offsetHeight}px`
      );
    };
    syncHeight();

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(this.root);
      this.registerCleanup(() => observer.disconnect());
    }
  }
}
