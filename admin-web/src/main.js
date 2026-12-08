/**
 * Composition Root — Điểm khởi chạy duy nhất của trang quản lý Lil’Daisy Fruits.
 * Áp dụng đúng kiến trúc & Dependency Injection như client-web.
 */
import { EventBus } from './core/EventBus.js';
import { WebStorageAdapter } from './core/StorageAdapter.js';
import { ADMIN_CONFIG } from './domain/data/config.js';

import { AdminOrderRepository } from './domain/repositories/AdminOrderRepository.js';
import { AdminProductRepository } from './domain/repositories/AdminProductRepository.js';
import { AdminCategoryRepository } from './domain/repositories/AdminCategoryRepository.js';
import { AdminFeedbackRepository } from './domain/repositories/AdminFeedbackRepository.js';

import { AdminOrderService } from './domain/services/AdminOrderService.js';
import { AdminProductService } from './domain/services/AdminProductService.js';
import { AdminCategoryService } from './domain/services/AdminCategoryService.js';
import { AdminCustomerService } from './domain/services/AdminCustomerService.js';
import { AdminFeedbackService } from './domain/services/AdminFeedbackService.js';
import { AdminRevenueService } from './domain/services/AdminRevenueService.js';

import { ToastController } from './ui/components/ToastController.js';
import { ModalController } from './ui/components/ModalController.js';
import { SidebarController } from './ui/components/SidebarController.js';
import { OrdersPanelController } from './ui/components/OrdersPanelController.js';
import { ProductsPanelController } from './ui/components/ProductsPanelController.js';
import { CustomersPanelController } from './ui/components/CustomersPanelController.js';
import { FeedbackPanelController } from './ui/components/FeedbackPanelController.js';
import { RevenuePanelController } from './ui/components/RevenuePanelController.js';

function bootstrapAdmin() {
  const eventBus = new EventBus();
  const storage = new WebStorageAdapter('localStorage');

  // 1. Repositories
  const orderRepository = new AdminOrderRepository(storage);
  const productRepository = new AdminProductRepository(storage);
  const categoryRepository = new AdminCategoryRepository(storage);
  const feedbackRepository = new AdminFeedbackRepository(storage, {
    sheetUrl: ADMIN_CONFIG.feedbackSheetUrl,
  });

  // 2. Domain Services
  const orderService = new AdminOrderService({ orderRepository, eventBus });
  const productService = new AdminProductService({ productRepository, eventBus });
  const categoryService = new AdminCategoryService({ categoryRepository, eventBus });
  const customerService = new AdminCustomerService({ orderRepository });
  const feedbackService = new AdminFeedbackService({ feedbackRepository, eventBus });
  const revenueService = new AdminRevenueService({
    orderRepository,
    sheetUrl: ADMIN_CONFIG.revenueSheetUrl,
  });

  // 3. UI Controllers
  const toast = new ToastController(document.getElementById('toast-status'));
  const modal = new ModalController(
    /** @type {HTMLDialogElement} */ (document.getElementById('admin-modal'))
  );

  new SidebarController(document.querySelector('[data-admin-shell]'), { eventBus });

  new OrdersPanelController(document.querySelector('[data-section="orders"]'), {
    orderService,
    modal,
    toast,
    eventBus,
  });

  new ProductsPanelController(document.querySelector('[data-section="products"]'), {
    productService,
    categoryService,
    modal,
    toast,
    eventBus,
  });

  new CustomersPanelController(document.querySelector('[data-section="customers"]'), {
    customerService,
    modal,
    eventBus,
  });

  new FeedbackPanelController(document.querySelector('[data-section="feedback"]'), {
    feedbackService,
    modal,
    toast,
    eventBus,
  });

  new RevenuePanelController(document.querySelector('[data-section="revenue"]'), {
    revenueService,
    toast,
    eventBus,
  });
}

bootstrapAdmin();
