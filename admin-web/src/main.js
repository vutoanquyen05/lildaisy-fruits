/**
 * Composition Root — Điểm khởi chạy duy nhất của trang quản lý Lil’Daisy Fruits.
 * Đồng bộ trực tiếp với Node.js + PostgreSQL Backend qua ApiClient & SSE thời gian thực.
 */
import { ApiClient } from '../../src/core/ApiClient.js';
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

async function bootstrapAdmin() {
  const eventBus = new EventBus();
  const apiClient = new ApiClient();
  const storage = new WebStorageAdapter('localStorage');

  // 1. Repositories
  const orderRepository = new AdminOrderRepository(storage);
  const productRepository = new AdminProductRepository(storage);
  const categoryRepository = new AdminCategoryRepository(storage);
  const feedbackRepository = new AdminFeedbackRepository(storage, {
    sheetUrl: ADMIN_CONFIG.feedbackSheetUrl,
    apiClient,
  });

  // Nạp dữ liệu chuẩn từ PostgreSQL trước khi render
  const refreshAllFromServer = async () => {
    try {
      const { ok, data } = await apiClient.request('/api/admin/bootstrap');
      if (!ok) return;
      if (Array.isArray(data.products)) {
        productRepository.saveAll(data.products);
        eventBus.emit('products:changed');
      }
      if (Array.isArray(data.categories)) {
        categoryRepository.saveAll(data.categories);
        eventBus.emit('categories:changed');
      }
      if (Array.isArray(data.orders)) {
        orderRepository.saveAll(data.orders);
        eventBus.emit('orders:changed');
      }
      if (Array.isArray(data.feedbacks) && data.feedbacks.length > 0) {
        feedbackRepository.saveAll(data.feedbacks);
        eventBus.emit('feedback:changed');
      }
    } catch {
      // Giữ cache localStorage nếu Backend tạm dừng
    }
  };

  await refreshAllFromServer();

  // 2. Domain Services
  const orderService = new AdminOrderService({ orderRepository, eventBus, apiClient });
  const productService = new AdminProductService({
    productRepository,
    categoryRepository,
    eventBus,
    apiClient,
  });
  const categoryService = new AdminCategoryService({ categoryRepository, eventBus, apiClient });
  const customerService = new AdminCustomerService({ orderRepository });
  const feedbackService = new AdminFeedbackService({ feedbackRepository, eventBus });
  const revenueService = new AdminRevenueService({
    orderRepository,
    sheetUrl: ADMIN_CONFIG.revenueSheetUrl,
    apiClient,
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

  // 4. Lắng nghe cập nhật thời gian thực qua SSE từ trang khách hàng / tab khác
  apiClient.subscribeEvents(async topic => {
    try {
      if (topic === 'orders:changed') {
        const { ok, data } = await apiClient.request('/api/admin/orders');
        if (ok && Array.isArray(data.orders)) {
          orderRepository.saveAll(data.orders);
          eventBus.emit('orders:changed');
        }
      } else if (topic === 'products:changed') {
        const { ok, data } = await apiClient.request('/api/admin/products');
        if (ok && Array.isArray(data.products)) {
          productRepository.saveAll(data.products);
          eventBus.emit('products:changed');
        }
      } else if (topic === 'categories:changed') {
        const { ok, data } = await apiClient.request('/api/admin/categories');
        if (ok && Array.isArray(data.categories)) {
          categoryRepository.saveAll(data.categories);
          eventBus.emit('categories:changed');
        }
      } else if (topic === 'feedback:changed') {
        const { ok, data } = await apiClient.request('/api/admin/feedbacks');
        if (ok && Array.isArray(data.items)) {
          feedbackRepository.saveAll(data.items);
          eventBus.emit('feedback:changed');
        }
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  });
}

bootstrapAdmin();
