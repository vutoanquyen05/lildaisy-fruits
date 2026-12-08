import { BaseComponent } from '../../core/BaseComponent.js';
import { ORDER_FILTER_TABS } from '../../domain/models/Order.js';
import { ModalController } from './ModalController.js';
import { renderProductDetailView } from './ProductDetailView.js';
import { renderCartModalView } from './CartModalView.js';
import { renderCheckoutConfirmView } from './CheckoutConfirmView.js';
import { renderCheckoutAddressFormView } from './CheckoutAddressFormView.js';
import { renderOrderSuccessView } from './OrderSuccessView.js';

/**
 * ShopModalController — Điều phối hộp thoại mua sắm (#shop-modal) gồm:
 * 1) Chi tiết sản phẩm
 * 2) Giỏ hàng
 * 3) Xác nhận đặt hàng (chọn địa chỉ dạng combo box / thêm địa chỉ mới)
 * 4) Xác nhận đã đặt hàng
 */
export class ShopModalController extends BaseComponent {
  /**
   * @param {HTMLDialogElement} dialogElement
   * @param {object} deps
   * @param {import('../../domain/services/CartService.js').CartService} deps.cartService
   * @param {import('../../domain/services/OrderService.js').OrderService} deps.orderService
   * @param {import('../../domain/services/AddressService.js').AddressService} deps.addressService
   * @param {import('../../domain/services/MapLocationService.js').MapLocationService} deps.mapLocationService
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(
    dialogElement,
    { cartService, orderService, addressService, mapLocationService, toast, eventBus }
  ) {
    super(dialogElement);
    this.cartService = cartService;
    this.orderService = orderService;
    this.addressService = addressService;
    this.mapLocationService = mapLocationService;
    this.toast = toast;
    this.eventBus = eventBus;

    this.activeViewCleanup = null;
    this.modal = new ModalController(dialogElement, {
      onClose: () => this.#cleanupActiveView(),
    });
    this.bodyEl = this.$('[data-shop-modal-body]');

    this.registerCleanup(() => this.#cleanupActiveView());

    this.registerCleanup(
      this.eventBus.on('ui:open-product', ({ product }) => {
        this.openProductDetail(product);
      })
    );

    this.registerCleanup(
      this.eventBus.on('ui:open-cart', () => {
        this.openCart();
      })
    );

    this.registerCleanup(
      this.eventBus.on('checkout:authenticated', () => {
        this.executeCheckout();
      })
    );
  }

  /**
   * @param {import('../../domain/models/Product.js').Product} product
   */
  openProductDetail(product) {
    const view = renderProductDetailView({
      product,
      onAddToCart: note => {
        this.cartService.addItem(product.id, note);
        this.modal.close();
        this.toast.show(`Đã thêm ${product.title}`);
      },
    });

    this.#mountView(view);
    this.modal.open('default');
  }

  openCart() {
    const view = renderCartModalView({
      cartService: this.cartService,
      onRerenderCart: () => this.openCart(),
      onRequestCheckout: () => this.executeCheckout(),
    });

    this.#mountView(view);
    this.modal.open('default');
  }

  executeCheckout() {
    const check = this.orderService.canCheckout();
    if (!check.ok) {
      if (check.reason === 'unauthenticated') {
        this.eventBus.emit('ui:require-auth-for-checkout');
        return;
      }
      this.openCart();
      return;
    }

    this.openCheckoutConfirm();
  }

  /**
   * @param {string | null} [selectedAddressId=null]
   */
  openCheckoutConfirm(selectedAddressId = null) {
    const addresses = this.addressService.getCurrentUserAddresses();
    const view = renderCheckoutConfirmView({
      cartService: this.cartService,
      addresses,
      selectedAddressId,
      onAddAddress: currentId => this.openCheckoutAddAddress(currentId),
      onBackToCart: () => this.openCart(),
      onConfirmOrder: address => this.#submitOrder(address),
    });

    this.#mountView(view.element, view.destroy);
    this.modal.open('default');
    const titleEl = this.$('#shop-modal-title');
    if (titleEl) titleEl.focus();
  }

  /**
   * @param {string | null} [previousAddressId=null]
   */
  openCheckoutAddAddress(previousAddressId = null) {
    const view = renderCheckoutAddressFormView({
      addressService: this.addressService,
      mapLocationService: this.mapLocationService,
      onCancel: () => this.openCheckoutConfirm(previousAddressId),
      onSaved: newAddress => {
        this.toast.show('Đã lưu địa chỉ mới');
        this.openCheckoutConfirm(newAddress.id);
      },
    });

    this.#mountView(view.element, view.destroy);
    this.modal.open('default');
    const titleEl = this.$('#shop-modal-title');
    if (titleEl) titleEl.focus();
  }

  /**
   * @param {import('../../domain/models/Address.js').Address} address
   */
  async #submitOrder(address) {
    const outcome = await this.orderService.placeOrderFromCart({ address });
    if (!outcome.ok) {
      if (outcome.reason === 'unauthenticated') {
        this.eventBus.emit('ui:require-auth-for-checkout');
      } else {
        this.openCart();
      }
      return;
    }

    const successView = renderOrderSuccessView({
      order: outcome.order,
      onViewOrders: () => {
        this.modal.close();
        this.eventBus.emit('ui:open-orders', { status: ORDER_FILTER_TABS.STATUS });
      },
      onBackToCart: () => this.openCart(),
    });

    this.#mountView(successView);
    this.modal.open('default');
    const titleEl = this.$('#shop-modal-title');
    if (titleEl) titleEl.focus();
  }

  /**
   * @param {HTMLElement} element
   * @param {(() => void) | null} [cleanup=null]
   */
  #mountView(element, cleanup = null) {
    this.#cleanupActiveView();
    this.activeViewCleanup = cleanup;
    this.bodyEl.replaceChildren(element);
  }

  #cleanupActiveView() {
    if (typeof this.activeViewCleanup === 'function') {
      this.activeViewCleanup();
      this.activeViewCleanup = null;
    }
  }
}
