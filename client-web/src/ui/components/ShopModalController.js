import { BaseComponent } from '../../core/BaseComponent.js';
import { ORDER_STATUS } from '../../domain/models/Order.js';
import { ModalController } from './ModalController.js';
import { renderProductDetailView } from './ProductDetailView.js';
import { renderCartModalView } from './CartModalView.js';
import { renderOrderSuccessView } from './OrderSuccessView.js';

/**
 * ShopModalController — Điều phối hộp thoại mua sắm (#shop-modal) gồm 3 chế độ:
 * 1) Chi tiết sản phẩm
 * 2) Giỏ hàng
 * 3) Xác nhận đã đặt hàng
 */
export class ShopModalController extends BaseComponent {
  /**
   * @param {HTMLDialogElement} dialogElement
   * @param {object} deps
   * @param {import('../../domain/services/CartService.js').CartService} deps.cartService
   * @param {import('../../domain/services/OrderService.js').OrderService} deps.orderService
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(dialogElement, { cartService, orderService, toast, eventBus }) {
    super(dialogElement);
    this.cartService = cartService;
    this.orderService = orderService;
    this.toast = toast;
    this.eventBus = eventBus;

    this.modal = new ModalController(dialogElement);
    this.bodyEl = this.$('[data-shop-modal-body]');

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

    this.bodyEl.replaceChildren(view);
    this.modal.open('default');
  }

  openCart() {
    const view = renderCartModalView({
      cartService: this.cartService,
      onRerenderCart: () => this.openCart(),
      onRequestCheckout: () => this.executeCheckout(),
    });

    this.bodyEl.replaceChildren(view);
    this.modal.open('default');
  }

  executeCheckout() {
    const outcome = this.orderService.placeOrderFromCart();

    if (!outcome.ok) {
      if (outcome.reason === 'unauthenticated') {
        this.eventBus.emit('ui:require-auth-for-checkout');
        return;
      }
      this.openCart();
      return;
    }

    const successView = renderOrderSuccessView({
      order: outcome.order,
      onViewOrders: () => {
        this.modal.close();
        this.eventBus.emit('ui:open-orders', { status: ORDER_STATUS.PENDING });
      },
      onBackToCart: () => this.openCart(),
    });

    this.bodyEl.replaceChildren(successView);
    this.modal.open('default');
    const titleEl = this.$('#shop-modal-title');
    if (titleEl) titleEl.focus();
  }
}
