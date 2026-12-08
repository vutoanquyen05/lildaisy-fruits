/**
 * Composition Root — Điểm khởi chạy duy nhất của ứng dụng Lil’Daisy Fruits.
 * Áp dụng Dependency Injection (SOLID - DIP): khởi tạo các Adapter, Repository,
 * Domain Service và gắn vào các UI Controller độc lập.
 */
import { EventBus } from './core/EventBus.js';
import { InMemoryStorageAdapter, WebStorageAdapter } from './core/StorageAdapter.js';

import {
  BASKET_BUDGET_FILTERS,
  BOX_BUDGET_FILTERS,
  FRUIT_BUDGET_FILTERS,
  GIFT_BASKET_PRODUCTS,
  GIFT_BOX_PRODUCTS,
  IMPORTED_FRUIT_PRODUCTS,
  STORE_CONTACT,
} from './domain/data/catalogData.js';

import { CatalogRepository } from './domain/repositories/CatalogRepository.js';
import { CartRepository } from './domain/repositories/CartRepository.js';
import { AccountRepository } from './domain/repositories/AccountRepository.js';
import { OrderRepository } from './domain/repositories/OrderRepository.js';
import { AddressRepository } from './domain/repositories/AddressRepository.js';

import { CatalogFilterService } from './domain/services/CatalogFilterService.js';
import { CartService } from './domain/services/CartService.js';
import { CryptoHasher } from './domain/services/CryptoHasher.js';
import { AuthService } from './domain/services/AuthService.js';
import { OrderService } from './domain/services/OrderService.js';
import { AddressService } from './domain/services/AddressService.js';
import { MapLocationService } from './domain/services/MapLocationService.js';
import { FeedbackService } from './domain/services/FeedbackService.js';

import { ToastController } from './ui/components/ToastController.js';
import { HeaderController } from './ui/components/HeaderController.js';
import { CatalogSectionController } from './ui/components/CatalogSectionController.js';
import { ShopModalController } from './ui/components/ShopModalController.js';
import { AccountModalController } from './ui/components/AccountModalController.js';
import { ContactFormController } from './ui/components/ContactFormController.js';

function bootstrapApp() {
  const eventBus = new EventBus();

  // 1. Tầng Lưu trữ (Storage Adapters)
  // - Giỏ hàng lưu bền vững qua localStorage
  // - Tài khoản & Đơn hàng lưu tạm trong phiên (dễ dàng đổi sang API / DB sau này)
  const persistentStorage = new WebStorageAdapter('localStorage');
  const sessionMemoryStorage = new InMemoryStorageAdapter();

  // 2. Tầng Truy cập Dữ liệu (Repositories)
  const catalogRepository = new CatalogRepository({
    baskets: GIFT_BASKET_PRODUCTS,
    boxes: GIFT_BOX_PRODUCTS,
    fruits: IMPORTED_FRUIT_PRODUCTS,
  });
  const cartRepository = new CartRepository(persistentStorage, catalogRepository);
  const accountRepository = new AccountRepository(sessionMemoryStorage);
  const orderRepository = new OrderRepository(sessionMemoryStorage);
  const addressRepository = new AddressRepository(sessionMemoryStorage);

  // 3. Tầng Nghiệp vụ (Domain Services)
  const filterService = new CatalogFilterService();
  const cartService = new CartService({
    cartRepository,
    catalogRepository,
    eventBus,
  });
  const cryptoHasher = new CryptoHasher();
  const authService = new AuthService({
    accountRepository,
    cryptoHasher,
    eventBus,
  });
  const orderService = new OrderService({
    orderRepository,
    cartService,
    authService,
    eventBus,
  });
  const addressService = new AddressService({
    addressRepository,
    authService,
    eventBus,
  });
  const mapLocationService = new MapLocationService();
  const feedbackService = new FeedbackService(STORE_CONTACT);

  // 4. Tầng Giao diện (UI Controllers)
  const toast = new ToastController(document.getElementById('toast-status'));

  new HeaderController(document.querySelector('[data-site-header]'), {
    cartService,
    eventBus,
  });

  new CatalogSectionController(document.querySelector('[data-catalog="baskets"]'), {
    collectionKey: 'baskets',
    budgetFilters: BASKET_BUDGET_FILTERS,
    catalogRepository,
    filterService,
    eventBus,
  });

  new CatalogSectionController(document.querySelector('[data-catalog="boxes"]'), {
    collectionKey: 'boxes',
    budgetFilters: BOX_BUDGET_FILTERS,
    catalogRepository,
    filterService,
    eventBus,
  });

  new CatalogSectionController(document.querySelector('[data-catalog="fruits"]'), {
    collectionKey: 'fruits',
    budgetFilters: FRUIT_BUDGET_FILTERS,
    catalogRepository,
    filterService,
    eventBus,
  });

  new ShopModalController(
    /** @type {HTMLDialogElement} */ (document.getElementById('shop-modal')),
    {
      cartService,
      orderService,
      addressService,
      mapLocationService,
      toast,
      eventBus,
    }
  );

  new AccountModalController(
    /** @type {HTMLDialogElement} */ (document.getElementById('account-modal')),
    {
      authService,
      orderService,
      addressService,
      mapLocationService,
      eventBus,
    }
  );

  new ContactFormController(
    /** @type {HTMLFormElement} */ (document.getElementById('feedback-form')),
    {
      feedbackService,
      toast,
    }
  );
}

bootstrapApp();
