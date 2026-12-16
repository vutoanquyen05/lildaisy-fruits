import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';
import { ORDER_EMPTY_MESSAGES, ORDER_FILTER_TABS, ORDER_STATUS } from '../../domain/models/Order.js';
import { ModalController } from './ModalController.js';
import { InteractiveMapController } from './InteractiveMapController.js';
import { attachMapSearchSuggestions } from './AddressMapAutocomplete.js';

const ACCOUNT_MODES = Object.freeze({
  SIGNUP: 'signup',
  SIGNUP_OTP: 'signup-otp',
  SIGNUP_SUCCESS: 'signup-success',
  LOGIN: 'login',
  RECOVER: 'recover',
  RESET_SUCCESS: 'reset-success',
  PROFILE: 'profile',
  PERSONAL_INFO: 'personal-info',
  CHANGE_PASSWORD: 'change-password',
  ORDERS: 'orders',
  ADDRESSES: 'addresses',
});

const MODE_TITLES = Object.freeze({
  [ACCOUNT_MODES.SIGNUP]: 'Đăng ký',
  [ACCOUNT_MODES.SIGNUP_OTP]: 'Xác nhận số điện thoại',
  [ACCOUNT_MODES.SIGNUP_SUCCESS]: 'Đăng ký thành công',
  [ACCOUNT_MODES.LOGIN]: 'Đăng nhập',
  [ACCOUNT_MODES.RECOVER]: 'Quên mật khẩu',
  [ACCOUNT_MODES.RESET_SUCCESS]: 'Đổi mật khẩu thành công',
  [ACCOUNT_MODES.PROFILE]: 'Tài khoản',
  [ACCOUNT_MODES.PERSONAL_INFO]: 'Thông tin cá nhân',
  [ACCOUNT_MODES.CHANGE_PASSWORD]: 'Đổi mật khẩu',
  [ACCOUNT_MODES.ORDERS]: 'Đơn hàng',
  [ACCOUNT_MODES.ADDRESSES]: 'Địa chỉ',
});

const RECOVERY_STEPS = Object.freeze({
  REQUEST_OTP: 'request_otp',
  VERIFY_OTP: 'verify_otp',
  RESET_PASSWORD: 'reset_password',
});

const PHONE_OTP_COOLDOWN_SECONDS = 30;

/**
 * AccountModalController — Điều phối giao diện Tài khoản (#account-modal):
 * Đăng ký, Đăng nhập, Quên mật khẩu (OTP), Hồ sơ cá nhân và Quản lý đơn hàng.
 * Toàn bộ nghiệp vụ mật khẩu, phiên & dữ liệu đều ủy quyền sang AuthService / OrderService.
 */
export class AccountModalController extends BaseComponent {
  /**
   * @param {HTMLDialogElement} dialogElement
   * @param {object} deps
   * @param {import('../../domain/services/AuthService.js').AuthService} deps.authService
   * @param {import('../../domain/services/OrderService.js').OrderService} deps.orderService
   * @param {import('../../domain/services/AddressService.js').AddressService} deps.addressService
   * @param {import('../../domain/services/MapLocationService.js').MapLocationService} deps.mapLocationService
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(
    dialogElement,
    { authService, orderService, addressService, mapLocationService, eventBus }
  ) {
    super(dialogElement);
    this.authService = authService;
    this.orderService = orderService;
    this.addressService = addressService;
    this.mapLocationService = mapLocationService;
    this.eventBus = eventBus;
    this.pendingMapLocation = null;

    this.mode = ACCOUNT_MODES.SIGNUP;
    this.checkoutPending = false;
    this.recoveryStep = RECOVERY_STEPS.REQUEST_OTP;
    this.lastRecoveredPhone = '';
    this.phoneOtpRemainingSeconds = 0;
    this.phoneOtpTimerId = null;
    this.pendingOtpPhone = '';
    this.cpwOtpRemainingSeconds = 0;
    this.cpwOtpTimerId = null;
    this.cpwOtpVerified = false;
    this.signupOtpRemainingSeconds = 0;
    this.signupOtpTimerId = null;

    this.modal = new ModalController(dialogElement, {
      onClose: () => this.#handleModalClose(),
    });

    // Tham chiếu các vùng giao diện con
    this.titleEl = this.$('[data-account-title]');
    this.authForm = /** @type {HTMLFormElement} */ (this.$('[data-auth-form]'));
    this.signupFieldsEl = this.$('[data-signup-fields]');
    this.nameInput = /** @type {HTMLInputElement} */ (this.$('[data-auth-name]'));
    this.phoneInput = /** @type {HTMLInputElement} */ (this.$('[data-auth-phone]'));
    this.passwordInput = /** @type {HTMLInputElement} */ (this.$('[data-auth-password]'));
    this.confirmGroupEl = this.$('[data-confirm-group]');
    this.confirmInput = /** @type {HTMLInputElement} */ (this.$('[data-auth-confirm]'));
    this.authErrorEl = this.$('[data-auth-error]');
    this.authSubmitBtn = /** @type {HTMLButtonElement} */ (this.$('[data-auth-submit]'));
    this.authSwitchBtn = /** @type {HTMLButtonElement} */ (this.$('[data-auth-switch]'));
    this.forgotBtn = /** @type {HTMLButtonElement} */ (this.$('[data-auth-forgot]'));

    this.signupOtpForm = /** @type {HTMLFormElement} */ (this.$('[data-signup-otp-form]'));
    this.signupOtpPhoneInput = /** @type {HTMLInputElement} */ (this.$('[data-signup-otp-phone]'));
    this.signupResendOtpBtn = /** @type {HTMLButtonElement} */ (this.$('[data-signup-resend-otp]'));
    this.signupOtpHintEl = this.$('[data-signup-otp-hint]');
    this.signupOtpCodeInput = /** @type {HTMLInputElement} */ (this.$('[data-signup-otp-code]'));
    this.signupOtpErrorEl = this.$('[data-signup-otp-error]');
    this.signupOtpBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-signup-otp-back]'));
    this.signupOtpSubmitBtn = /** @type {HTMLButtonElement} */ (this.$('[data-signup-otp-submit]'));

    this.signupSuccessSection = this.$('[data-signup-success-view]');
    this.signupSuccessMessageEl = this.$('[data-signup-success-message]');
    this.signupSuccessContinueBtn = /** @type {HTMLButtonElement} */ (
      this.$('[data-signup-success-continue]')
    );

    this.recoveryForm = /** @type {HTMLFormElement} */ (this.$('[data-recovery-form]'));
    this.recoveryPhoneInput = /** @type {HTMLInputElement} */ (this.$('[data-recovery-phone]'));
    this.otpFieldset = /** @type {HTMLFieldSetElement} */ (this.$('[data-otp-fieldset]'));
    this.otpHintEl = this.$('[data-otp-hint]');
    this.otpCodeInput = /** @type {HTMLInputElement} */ (this.$('[data-otp-code]'));
    this.resetFieldset = /** @type {HTMLFieldSetElement} */ (this.$('[data-reset-fieldset]'));
    this.newPasswordInput = /** @type {HTMLInputElement} */ (this.$('[data-new-password]'));
    this.confirmNewPasswordInput = /** @type {HTMLInputElement} */ (this.$('[data-confirm-new-password]'));
    this.recoveryErrorEl = this.$('[data-recovery-error]');
    this.recoverySubmitBtn = /** @type {HTMLButtonElement} */ (this.$('[data-recovery-submit]'));
    this.recoveryBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-recovery-back]'));

    this.resetSuccessSection = this.$('[data-reset-success-view]');
    this.resetSuccessMessageEl = this.$('[data-reset-success-message]');
    this.resetSuccessLoginBtn = /** @type {HTMLButtonElement} */ (this.$('[data-reset-success-login]'));

    this.profileSection = this.$('[data-profile-view]');
    this.welcomeEl = this.$('[data-profile-welcome]');
    this.viewAdminPortalBtn = /** @type {HTMLAnchorElement | null} */ (this.$('[data-profile-admin]'));
    this.viewPersonalInfoBtn = this.$('[data-profile-info]');
    this.viewChangePasswordBtn = this.$('[data-profile-change-password]');
    this.viewOrdersBtn = this.$('[data-profile-orders]');
    this.viewAddressesBtn = this.$('[data-profile-addresses]');
    this.logoutBtn = this.$('[data-profile-logout]');

    this.personalInfoSection = this.$('[data-personal-info-view]');
    this.infoDisplayEl = this.$('[data-info-display]');
    this.infoNameValEl = this.$('[data-info-name-value]');
    this.infoGenderValEl = this.$('[data-info-gender-value]');
    this.infoPhoneValEl = this.$('[data-info-phone-value]');
    this.infoStatusEl = this.$('[data-info-status]');
    this.infoBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-info-back]'));
    this.infoEditBtn = /** @type {HTMLButtonElement} */ (this.$('[data-info-edit]'));

    this.infoForm = /** @type {HTMLFormElement} */ (this.$('[data-info-form]'));
    this.infoEditNameInput = /** @type {HTMLInputElement} */ (this.$('[data-info-edit-name]'));
    this.infoEditPhoneInput = /** @type {HTMLInputElement} */ (this.$('[data-info-edit-phone]'));
    this.infoSendOtpBtn = /** @type {HTMLButtonElement} */ (this.$('[data-info-send-otp]'));
    this.infoOtpBox = this.$('[data-info-otp-box]');
    this.infoOtpHintEl = this.$('[data-info-otp-hint]');
    this.infoOtpCodeInput = /** @type {HTMLInputElement} */ (this.$('[data-info-otp-code]'));
    this.infoVerifyOtpBtn = /** @type {HTMLButtonElement} */ (this.$('[data-info-verify-otp]'));
    this.infoErrorEl = this.$('[data-info-error]');
    this.infoCancelBtn = /** @type {HTMLButtonElement} */ (this.$('[data-info-cancel]'));

    this.changePwForm = /** @type {HTMLFormElement} */ (this.$('[data-change-pw-form]'));
    this.cpwPhoneInput = /** @type {HTMLInputElement} */ (this.$('[data-cpw-phone]'));
    this.cpwSendOtpBtn = /** @type {HTMLButtonElement} */ (this.$('[data-cpw-send-otp]'));
    this.cpwOtpBox = this.$('[data-cpw-otp-box]');
    this.cpwOtpHintEl = this.$('[data-cpw-otp-hint]');
    this.cpwOtpCodeInput = /** @type {HTMLInputElement} */ (this.$('[data-cpw-otp-code]'));
    this.cpwVerifyOtpBtn = /** @type {HTMLButtonElement} */ (this.$('[data-cpw-verify-otp]'));
    this.cpwFields = /** @type {HTMLFieldSetElement} */ (this.$('[data-cpw-fields]'));
    this.cpwNewPasswordInput = /** @type {HTMLInputElement} */ (this.$('[data-cpw-new-password]'));
    this.cpwConfirmPasswordInput = /** @type {HTMLInputElement} */ (this.$('[data-cpw-confirm-password]'));
    this.cpwErrorEl = this.$('[data-cpw-error]');
    this.cpwBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-cpw-back]'));
    this.cpwSubmitBtn = /** @type {HTMLButtonElement} */ (this.$('[data-cpw-submit]'));

    this.ordersSection = this.$('[data-orders-view]');
    this.orderFilterBtns = this.$$('[data-order-filter]');
    this.orderSubfiltersEl = this.$('[data-order-status-subfilters]');
    this.orderSubfilterBtns = this.$$('[data-order-subfilter]');
    this.orderListEl = this.$('[data-order-list]');
    this.ordersBackBtn = this.$('[data-orders-back]');
    this.activeOrderSubfilter = ORDER_FILTER_TABS.STATUS;

    this.addressesSection = this.$('[data-addresses-view]');
    this.addressesDisplayEl = this.$('[data-addresses-display]');
    this.addressListEl = this.$('[data-address-list]');
    this.addressStatusEl = this.$('[data-address-status]');
    this.addressesBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-addresses-back]'));
    this.addressAddBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-add]'));

    this.addressForm = /** @type {HTMLFormElement} */ (this.$('[data-address-form]'));
    this.addressProvinceInput = /** @type {HTMLInputElement} */ (this.$('[data-address-province]'));
    this.addressMapOpenBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-map-open]'));
    this.addressDetailInput = /** @type {HTMLInputElement} */ (this.$('[data-address-detail]'));
    this.addressContactNameInput = /** @type {HTMLInputElement} */ (this.$('[data-address-contact-name]'));
    this.addressContactPhoneInput = /** @type {HTMLInputElement} */ (this.$('[data-address-contact-phone]'));
    this.addressDefaultToggle = /** @type {HTMLInputElement} */ (this.$('[data-address-default]'));
    this.addressErrorEl = this.$('[data-address-error]');
    this.addressCancelBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-cancel]'));

    this.addressMapViewEl = this.$('[data-address-map-view]');
    this.addressMapSearchBox = this.$('[data-address-map-search-box]');
    this.addressMapQueryInput = /** @type {HTMLInputElement} */ (this.$('[data-address-map-query]'));
    this.addressMapLookupBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-map-lookup]'));
    this.addressMapCanvas = this.$('[data-address-map-canvas]');
    this.addressMapErrorEl = this.$('[data-address-map-error]');
    this.addressMapBackBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-map-back]'));
    this.addressMapApplyBtn = /** @type {HTMLButtonElement} */ (this.$('[data-address-map-apply]'));
    this.mapRequestSeq = 0;

    this.interactiveMap = new InteractiveMapController(this.addressMapCanvas, {
      onPickLocation: ({ lat, lng }) => this.#handleMapSpotClicked(lat, lng),
      onLocateRequest: () => this.#handleLocateGps(),
    });
    this.registerCleanup(() => this.interactiveMap.destroy());

    this.addressMapSuggestions = attachMapSearchSuggestions({
      inputEl: this.addressMapQueryInput,
      containerEl: this.addressMapSearchBox,
      mapLocationService: this.mapLocationService,
      getBiasCenter: () => ({
        lat: this.interactiveMap.centerLat,
        lng: this.interactiveMap.centerLng,
      }),
      onSelect: resolved => {
        this.mapRequestSeq += 1;
        this.addressMapErrorEl.textContent = '';
        this.#setResolvedMapLocation(resolved, { moveMap: true });
      },
    });
    this.registerCleanup(() => this.addressMapSuggestions.destroy());

    this.#bindPhoneInputSanitizers();
    this.#bindFormAndNavigationEvents();
    this.#bindBusEvents();
  }

  openDefault() {
    this.authForm.reset();
    this.setMode(
      this.authService.isAuthenticated ? ACCOUNT_MODES.PROFILE : ACCOUNT_MODES.SIGNUP
    );
    this.#openForCurrentMode();
    this.titleEl.focus();
  }

  /**
   * @param {string} status
   */
  openOrders(status) {
    if (!this.authService.isAuthenticated) {
      this.openDefault();
      return;
    }
    this.setMode(ACCOUNT_MODES.ORDERS);
    this.renderOrders(status);
    this.#openForCurrentMode();
    this.titleEl.focus();
  }

  /**
   * @param {string} nextMode
   */
  setMode(nextMode) {
    this.mode = nextMode;
    const isSignup = nextMode === ACCOUNT_MODES.SIGNUP;
    const isSignupOtp = nextMode === ACCOUNT_MODES.SIGNUP_OTP;
    const isSignupSuccess = nextMode === ACCOUNT_MODES.SIGNUP_SUCCESS;
    const isLogin = nextMode === ACCOUNT_MODES.LOGIN;
    const isRecover = nextMode === ACCOUNT_MODES.RECOVER;
    const isResetSuccess = nextMode === ACCOUNT_MODES.RESET_SUCCESS;
    const isProfile = nextMode === ACCOUNT_MODES.PROFILE;
    const isPersonalInfo = nextMode === ACCOUNT_MODES.PERSONAL_INFO;
    const isChangePassword = nextMode === ACCOUNT_MODES.CHANGE_PASSWORD;
    const isOrders = nextMode === ACCOUNT_MODES.ORDERS;
    const isAddresses = nextMode === ACCOUNT_MODES.ADDRESSES;

    const heading = MODE_TITLES[nextMode] || 'Tài khoản';
    this.titleEl.textContent = heading;
    this.authSubmitBtn.textContent = heading;
    this.authSwitchBtn.textContent = isSignup
      ? 'Bạn đã có tài khoản ? Đăng nhập'
      : 'Bạn chưa có tài khoản ? Đăng ký';

    this.passwordInput.autocomplete = isSignup ? 'new-password' : 'current-password';
    this.passwordInput.value = '';
    this.confirmInput.value = '';
    this.confirmInput.disabled = !isSignup;
    this.confirmGroupEl.hidden = !isSignup;
    this.signupFieldsEl.hidden = !isSignup;
    this.forgotBtn.hidden = !isLogin;
    this.authErrorEl.textContent = '';
    this.authErrorEl.classList.remove('auth-form__error--success');

    this.authForm.hidden = !(isSignup || isLogin);
    this.signupOtpForm.hidden = !isSignupOtp;
    this.signupSuccessSection.hidden = !isSignupSuccess;
    this.recoveryForm.hidden = !isRecover;
    this.resetSuccessSection.hidden = !isResetSuccess;
    this.profileSection.hidden = !isProfile;
    this.personalInfoSection.hidden = !isPersonalInfo;
    this.changePwForm.hidden = !isChangePassword;
    this.ordersSection.hidden = !isOrders;
    this.addressesSection.hidden = !isAddresses;

    this.#resetRecoveryFormState();
    if (!isSignupOtp) {
      this.#resetSignupOtpState();
    }
    if (!isChangePassword) {
      this.#resetChangePasswordState();
    }
    this.orderListEl.replaceChildren();

    if (isSignupSuccess) {
      this.signupSuccessContinueBtn.textContent = this.checkoutPending
        ? 'Tiếp tục đặt hàng'
        : 'Vào tài khoản';
    }

    if (isResetSuccess) {
      this.resetSuccessLoginBtn.textContent = this.authService.isAuthenticated
        ? 'Quay lại tài khoản'
        : 'Đăng nhập';
    }

    if (isProfile && this.authService.currentUser) {
      const { name, phone, role } = this.authService.currentUser;
      this.welcomeEl.textContent = `Xin chào, ${name || phone}!`;
      if (this.viewAdminPortalBtn) {
        this.viewAdminPortalBtn.hidden = role !== 'admin';
      }
    } else if (this.viewAdminPortalBtn) {
      this.viewAdminPortalBtn.hidden = true;
    }

    if (isPersonalInfo) {
      this.#renderPersonalInfoDisplay();
      this.#setPersonalInfoEditing(false);
    }

    if (isChangePassword) {
      this.#resetChangePasswordState();
    }

    if (isAddresses) {
      this.#renderAddressesList();
      this.#setAddressViewState('list');
    }

    if (this.modal.isOpen) {
      this.#openForCurrentMode();
    }
  }

  /**
   * @param {string} statusFilter
   */
  renderOrders(statusFilter) {
    if (!this.authService.isAuthenticated) return;

    const isStatusTab =
      statusFilter === ORDER_FILTER_TABS.STATUS ||
      statusFilter === ORDER_STATUS.PENDING ||
      statusFilter === ORDER_STATUS.APPROVED;

    const activeMainTab = isStatusTab ? ORDER_FILTER_TABS.STATUS : statusFilter;
    if (isStatusTab) {
      this.activeOrderSubfilter = statusFilter;
    }

    for (const btn of this.orderFilterBtns) {
      const isActive = btn.dataset.orderFilter === activeMainTab;
      btn.classList.toggle('chip--active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }

    if (this.orderSubfiltersEl) {
      this.orderSubfiltersEl.hidden = !isStatusTab;
      for (const btn of this.orderSubfilterBtns) {
        const isActive = btn.dataset.orderSubfilter === this.activeOrderSubfilter;
        btn.classList.toggle('chip--active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      }
    }

    const effectiveQueryFilter = isStatusTab ? this.activeOrderSubfilter : statusFilter;
    const orders = this.orderService.getCurrentUserOrders(effectiveQueryFilter);
    if (orders.length === 0) {
      const emptyPara = createElement('p', {
        className: 'orders-view__empty',
        text: ORDER_EMPTY_MESSAGES[effectiveQueryFilter] || 'Chưa có đơn hàng.',
      });
      this.orderListEl.replaceChildren(emptyPara);
      return;
    }

    const cards = orders.map(order =>
      createElement('article', { className: 'order-card' }, [
        createElement('div', { className: 'order-card__head' }, [
          createElement('strong', {
            className: 'order-card__id',
            text: `Đơn ${order.shortCode}`,
          }),
          createElement('span', {
            className: `order-card__badge${order.status === ORDER_STATUS.APPROVED || order.status === ORDER_STATUS.DELIVERED ? ' order-card__badge--approved' : ''}`,
            text: order.statusLabel,
          }),
        ]),
        createElement('p', {
          className: 'order-card__meta',
          text: order.formattedMeta,
        }),
        order.formattedEstimatedDelivery
          ? createElement('p', {
              className: 'order-card__estimate',
              text: order.formattedEstimatedDelivery,
            })
          : null,
        order.shippingSummary
          ? createElement('p', {
              className: 'order-card__meta',
              text: order.shippingSummary,
            })
          : null,
        createElement(
          'ul',
          { className: 'order-card__items' },
          order.lines.map(line => createElement('li', { text: line }))
        ),
        createElement('strong', {
          className: 'order-card__total',
          text: order.formattedTotalLabel,
        }),
      ])
    );

    this.orderListEl.replaceChildren(...cards);
  }

  #openForCurrentMode() {
    let size = 'narrow';
    if (this.mode === ACCOUNT_MODES.ORDERS) {
      size = 'wide';
    } else if (this.mode === ACCOUNT_MODES.ADDRESSES) {
      size = 'default';
    }
    this.modal.open(size);
  }

  #bindPhoneInputSanitizers() {
    const numericFields = [
      { input: this.phoneInput, maxLen: 10 },
      { input: this.recoveryPhoneInput, maxLen: 10 },
      { input: this.infoEditPhoneInput, maxLen: 10 },
      { input: this.addressContactPhoneInput, maxLen: 10 },
      { input: this.otpCodeInput, maxLen: 6 },
      { input: this.signupOtpCodeInput, maxLen: 6 },
      { input: this.infoOtpCodeInput, maxLen: 6 },
      { input: this.cpwOtpCodeInput, maxLen: 6 },
    ];

    for (const { input, maxLen } of numericFields) {
      if (!input) continue;
      this.listen(input, 'input', () => {
        const digits = input.value.replace(/[^0-9]/g, '').slice(0, maxLen);
        if (input.value !== digits) {
          const caret = input.value
            .slice(0, input.selectionStart || 0)
            .replace(/[^0-9]/g, '').length;
          input.value = digits;
          input.setSelectionRange(caret, caret);
        }
      });
    }
  }

  #bindFormAndNavigationEvents() {
    this.listen(this.authSwitchBtn, 'click', () => {
      const next =
        this.mode === ACCOUNT_MODES.SIGNUP ? ACCOUNT_MODES.LOGIN : ACCOUNT_MODES.SIGNUP;
      this.setMode(next);
      (next === ACCOUNT_MODES.SIGNUP ? this.nameInput : this.phoneInput).focus();
    });

    this.listen(this.forgotBtn, 'click', () => {
      const typedPhone = this.phoneInput.value;
      this.setMode(ACCOUNT_MODES.RECOVER);
      this.recoveryPhoneInput.value = typedPhone;
      this.recoveryPhoneInput.focus();
    });

    this.listen(this.recoveryBackBtn, 'click', () => {
      this.setMode(ACCOUNT_MODES.LOGIN);
      this.phoneInput.focus();
    });

    this.listen(this.resetSuccessLoginBtn, 'click', () => {
      if (this.authService.isAuthenticated) {
        this.setMode(ACCOUNT_MODES.PROFILE);
        this.titleEl.focus();
        return;
      }
      const savedPhone = this.lastRecoveredPhone;
      this.lastRecoveredPhone = '';
      this.setMode(ACCOUNT_MODES.LOGIN);
      if (savedPhone) {
        this.phoneInput.value = savedPhone;
      }
      this.passwordInput.focus();
    });

    this.listen(this.logoutBtn, 'click', async () => {
      await this.authService.logout();
      this.authForm.reset();
      this.setMode(ACCOUNT_MODES.LOGIN);
      this.phoneInput.focus();
    });

    this.listen(this.viewPersonalInfoBtn, 'click', () => {
      if (!this.authService.isAuthenticated) return;
      this.infoStatusEl.textContent = '';
      this.setMode(ACCOUNT_MODES.PERSONAL_INFO);
      this.titleEl.focus();
    });

    this.listen(this.infoBackBtn, 'click', () => {
      this.infoStatusEl.textContent = '';
      this.setMode(ACCOUNT_MODES.PROFILE);
      this.viewPersonalInfoBtn.focus();
    });

    this.listen(this.infoEditBtn, 'click', () => {
      this.#populatePersonalInfoForm();
      this.#setPersonalInfoEditing(true);
      this.infoEditNameInput.focus();
    });

    this.listen(this.infoCancelBtn, 'click', () => {
      this.#setPersonalInfoEditing(false);
      this.infoEditBtn.focus();
    });

    this.listen(this.infoForm, 'submit', event => this.#handlePersonalInfoSave(event));
    this.listen(this.infoEditPhoneInput, 'input', () => this.#handleEditPhoneInput());
    this.listen(this.infoSendOtpBtn, 'click', () => this.#handleSendPhoneOtp());
    this.listen(this.infoVerifyOtpBtn, 'click', () => this.#handleVerifyPhoneOtp());
    this.registerCleanup(() => this.#stopPhoneOtpCountdown());

    this.listen(this.viewChangePasswordBtn, 'click', () => {
      if (!this.authService.isAuthenticated) return;
      this.setMode(ACCOUNT_MODES.CHANGE_PASSWORD);
      this.cpwSendOtpBtn.focus();
    });
    this.listen(this.cpwBackBtn, 'click', () => {
      this.setMode(ACCOUNT_MODES.PROFILE);
      this.viewChangePasswordBtn.focus();
    });
    this.listen(this.cpwSendOtpBtn, 'click', () => this.#handleSendChangePwOtp());
    this.listen(this.cpwVerifyOtpBtn, 'click', () => this.#handleVerifyChangePwOtp());
    this.listen(this.changePwForm, 'submit', event => this.#handleChangePwSubmit(event));
    this.registerCleanup(() => this.#stopChangePwOtpCountdown());

    this.listen(this.viewOrdersBtn, 'click', () => {
      this.openOrders(this.orderService.getPreferredInitialStatus());
    });

    for (const btn of this.orderFilterBtns) {
      this.listen(btn, 'click', () => {
        const targetFilter = btn.dataset.orderFilter || ORDER_FILTER_TABS.DELIVERED;
        this.renderOrders(targetFilter);
      });
    }

    for (const btn of this.orderSubfilterBtns) {
      this.listen(btn, 'click', () => {
        this.renderOrders(btn.dataset.orderSubfilter || ORDER_FILTER_TABS.STATUS);
      });
    }

    this.listen(this.ordersBackBtn, 'click', () => {
      this.setMode(ACCOUNT_MODES.PROFILE);
      this.viewOrdersBtn.focus();
    });

    this.listen(this.viewAddressesBtn, 'click', () => {
      if (!this.authService.isAuthenticated) return;
      this.addressStatusEl.textContent = '';
      this.setMode(ACCOUNT_MODES.ADDRESSES);
      this.#openForCurrentMode();
      this.titleEl.focus();
    });

    this.listen(this.addressesBackBtn, 'click', () => {
      this.addressStatusEl.textContent = '';
      this.setMode(ACCOUNT_MODES.PROFILE);
      this.viewAddressesBtn.focus();
    });

    this.listen(this.addressAddBtn, 'click', () => {
      this.addressStatusEl.textContent = '';
      this.#populateNewAddressForm();
      this.#setAddressViewState('form');
      this.addressProvinceInput.focus();
    });

    this.listen(this.addressCancelBtn, 'click', () => {
      this.#setAddressViewState('list');
      this.addressAddBtn.focus();
    });

    this.listen(this.addressMapOpenBtn, 'click', () => this.#openAddressMapView());
    this.listen(this.addressMapLookupBtn, 'click', () => this.#handleMapLookup());
    this.listen(this.addressMapQueryInput, 'keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.#handleMapLookup();
      }
    });
    this.listen(this.addressMapBackBtn, 'click', () => {
      this.#setAddressViewState('form');
      this.addressProvinceInput.focus();
    });
    this.listen(this.addressMapApplyBtn, 'click', () => this.#applyMapLocation());

    this.listen(this.addressForm, 'submit', event => this.#handleAddressSave(event));

    this.listen(this.addressListEl, 'click', async event => {
      const target = /** @type {HTMLElement} */ (event.target);
      const setDefaultBtn = target.closest('[data-address-set-default]');
      if (setDefaultBtn) {
        const id = setDefaultBtn.getAttribute('data-address-set-default');
        if (id && (await this.addressService.setDefaultAddress(id))) {
          this.addressStatusEl.textContent = 'Đã cập nhật địa chỉ mặc định.';
        }
        return;
      }

      const deleteBtn = target.closest('[data-address-delete]');
      if (deleteBtn) {
        const id = deleteBtn.getAttribute('data-address-delete');
        if (id && (await this.addressService.deleteAddress(id))) {
          this.addressStatusEl.textContent = 'Đã xóa địa chỉ.';
        }
      }
    });

    this.listen(this.authForm, 'submit', event => this.#handleAuthSubmit(event));
    this.listen(this.signupOtpForm, 'submit', event => this.#handleSignupOtpSubmit(event));
    this.listen(this.signupResendOtpBtn, 'click', () => this.#handleSignupResendOtp());
    this.listen(this.signupOtpBackBtn, 'click', () => {
      this.setMode(ACCOUNT_MODES.SIGNUP);
      this.passwordInput.focus();
    });
    this.listen(this.signupSuccessContinueBtn, 'click', () => this.#handleSignupSuccessContinue());
    this.registerCleanup(() => this.#stopSignupOtpCountdown());
    this.listen(this.recoveryForm, 'submit', event => this.#handleRecoverySubmit(event));
  }

  #bindBusEvents() {
    this.registerCleanup(
      this.eventBus.on('ui:open-account', () => {
        this.openDefault();
      })
    );

    this.registerCleanup(
      this.eventBus.on('ui:require-auth-for-checkout', () => {
        if (this.authService.isAuthenticated) {
          this.eventBus.emit('checkout:authenticated');
          return;
        }
        this.checkoutPending = true;
        this.openDefault();
      })
    );

    this.registerCleanup(
      this.eventBus.on('ui:open-orders', ({ status }) => {
        this.openOrders(status || ORDER_FILTER_TABS.STATUS);
      })
    );

    this.registerCleanup(
      this.eventBus.on('addresses:changed', () => {
        if (this.mode === ACCOUNT_MODES.ADDRESSES) {
          this.#renderAddressesList();
        }
      })
    );

    this.registerCleanup(
      this.eventBus.on('orders:changed', () => {
        if (this.mode === ACCOUNT_MODES.ORDERS) {
          this.renderOrders(this.activeOrderSubfilter || ORDER_FILTER_TABS.DELIVERED);
        }
      })
    );
  }

  async #handleAuthSubmit(event) {
    event.preventDefault();
    if (this.authSubmitBtn.disabled) return;

    this.authErrorEl.textContent = '';
    this.authErrorEl.classList.remove('auth-form__error--success');
    this.authSubmitBtn.disabled = true;
    this.authSwitchBtn.disabled = true;

    try {
      const formData = new FormData(this.authForm);
      if (this.mode === ACCOUNT_MODES.SIGNUP) {
        const otpRes = await this.authService.requestSignupOtp({
          name: this.nameInput.value,
          gender: String(formData.get('gender') || 'Nam'),
          phone: this.phoneInput.value,
          password: this.passwordInput.value,
          confirmPassword: this.confirmInput.value,
        });

        if (!otpRes.ok) {
          this.authErrorEl.textContent = otpRes.message;
          if (otpRes.field === 'confirm') this.confirmInput.focus();
          else if (otpRes.field === 'password') this.passwordInput.focus();
          else this.phoneInput.focus();
          return;
        }

        this.setMode(ACCOUNT_MODES.SIGNUP_OTP);
        this.signupOtpPhoneInput.value = otpRes.phone;
        this.signupOtpHintEl.textContent = otpRes.hint;
        this.signupOtpCodeInput.value = '';
        this.signupOtpErrorEl.textContent = '';
        this.#startSignupOtpCountdown();
        this.signupOtpCodeInput.focus();
        return;
      }

      const result = await this.authService.login({
        phone: this.phoneInput.value,
        password: this.passwordInput.value,
      });

      if (!result.ok) {
        this.authErrorEl.textContent = result.message;
        if (result.field === 'confirm') this.confirmInput.focus();
        else if (result.field === 'password') this.passwordInput.focus();
        else this.phoneInput.focus();
        return;
      }

      if (this.checkoutPending && this.modal.isOpen) {
        this.checkoutPending = false;
        this.modal.close();
        this.eventBus.emit('checkout:authenticated');
        return;
      }

      this.setMode(ACCOUNT_MODES.PROFILE);
      this.titleEl.focus();
    } catch {
      this.authErrorEl.textContent = 'Chưa thể xử lý tài khoản. Vui lòng thử lại.';
    } finally {
      this.authSubmitBtn.disabled = false;
      this.authSwitchBtn.disabled = false;
    }
  }

  async #handleRecoverySubmit(event) {
    event.preventDefault();
    if (this.recoverySubmitBtn.disabled) return;

    const phone = this.recoveryPhoneInput.value;
    this.recoveryErrorEl.textContent = '';

    // Bước 1: Nhập số điện thoại đã đăng ký để lấy mã OTP
    if (this.recoveryStep === RECOVERY_STEPS.REQUEST_OTP) {
      const otpRes = await this.authService.requestPasswordOtp(phone);
      if (!otpRes.ok) {
        this.recoveryErrorEl.textContent = otpRes.message;
        this.recoveryPhoneInput.focus();
        return;
      }

      this.#applyRecoveryStep(RECOVERY_STEPS.VERIFY_OTP);
      this.otpHintEl.textContent = otpRes.hint;
      this.otpCodeInput.focus();
      return;
    }

    // Bước 2: Kiểm tra đúng mã OTP mới chuyển sang bước nhập mật khẩu mới & xác nhận mật khẩu
    if (this.recoveryStep === RECOVERY_STEPS.VERIFY_OTP) {
      const verifyRes = await this.authService.verifyPasswordOtp({
        phone,
        code: this.otpCodeInput.value,
      });

      if (!verifyRes.ok) {
        if (verifyRes.expired) {
          this.#resetRecoveryFormState();
          this.recoveryPhoneInput.value = phone;
          this.recoveryPhoneInput.focus();
        } else {
          this.otpCodeInput.focus();
        }
        this.recoveryErrorEl.textContent = verifyRes.message;
        return;
      }

      this.#applyRecoveryStep(RECOVERY_STEPS.RESET_PASSWORD);
      this.newPasswordInput.focus();
      return;
    }

    // Bước 3: Nhập mật khẩu mới và xác nhận mật khẩu mới
    this.recoverySubmitBtn.disabled = true;
    try {
      const resetRes = await this.authService.resetPasswordAfterOtp({
        phone,
        newPassword: this.newPasswordInput.value,
        confirmPassword: this.confirmNewPasswordInput.value,
      });

      if (!resetRes.ok) {
        if (resetRes.expired) {
          this.#resetRecoveryFormState();
          this.recoveryPhoneInput.value = phone;
          this.recoveryPhoneInput.focus();
        } else if (resetRes.field === 'confirmPassword') {
          this.confirmNewPasswordInput.focus();
        } else {
          this.newPasswordInput.focus();
        }
        this.recoveryErrorEl.textContent = resetRes.message;
        return;
      }

      this.lastRecoveredPhone = phone;
      this.setMode(ACCOUNT_MODES.RESET_SUCCESS);
      this.resetSuccessMessageEl.textContent = resetRes.message;
      this.resetSuccessLoginBtn.focus();
    } catch {
      this.recoveryErrorEl.textContent = 'Chưa thể đổi mật khẩu. Vui lòng thử lại.';
    } finally {
      this.recoverySubmitBtn.disabled = false;
    }
  }

  /**
   * Chuyển đổi giao diện rõ ràng giữa 3 bước của luồng Quên mật khẩu.
   * @param {string} step
   */
  #applyRecoveryStep(step) {
    this.recoveryStep = step;
    const isRequest = step === RECOVERY_STEPS.REQUEST_OTP;
    const isVerify = step === RECOVERY_STEPS.VERIFY_OTP;
    const isReset = step === RECOVERY_STEPS.RESET_PASSWORD;

    this.recoveryPhoneInput.readOnly = !isRequest;

    this.otpFieldset.hidden = !isVerify;
    this.otpFieldset.disabled = !isVerify;

    this.resetFieldset.hidden = !isReset;
    this.resetFieldset.disabled = !isReset;

    if (isRequest) {
      this.recoverySubmitBtn.textContent = 'Lấy mã OTP';
    } else if (isVerify) {
      this.recoverySubmitBtn.textContent = 'Xác nhận OTP';
    } else {
      this.recoverySubmitBtn.textContent = 'Đổi mật khẩu';
    }
  }

  #resetRecoveryFormState() {
    this.authService.clearOtpChallenge();
    this.recoveryForm.reset();
    this.#applyRecoveryStep(RECOVERY_STEPS.REQUEST_OTP);
    this.otpHintEl.textContent = '';
    this.recoveryErrorEl.textContent = '';
  }

  #renderPersonalInfoDisplay() {
    const user = this.authService.currentUser;
    if (!user) return;
    this.infoNameValEl.textContent = user.name || 'Chưa cập nhật';
    this.infoGenderValEl.textContent = user.gender || 'Nam';
    this.infoPhoneValEl.textContent = user.phone;
  }

  #populatePersonalInfoForm() {
    const user = this.authService.currentUser;
    if (!user) return;
    this.infoEditNameInput.value = user.name || '';
    this.infoEditPhoneInput.value = user.phone || '';
    const genderValue = user.gender === 'Nữ' ? 'Nữ' : 'Nam';
    for (const radio of this.infoForm.querySelectorAll('input[name="editGender"]')) {
      radio.checked = radio.value === genderValue;
    }
    this.#resetPhoneOtpState();
  }

  /**
   * @param {boolean} editing
   */
  #setPersonalInfoEditing(editing) {
    this.infoDisplayEl.hidden = editing;
    this.infoForm.hidden = !editing;
    this.infoErrorEl.textContent = '';
    this.infoErrorEl.classList.remove('auth-form__error--success');
    if (!editing) {
      this.#resetPhoneOtpState();
    }
  }

  #handleEditPhoneInput() {
    const typedPhone = this.infoEditPhoneInput.value.trim();
    this.infoErrorEl.textContent = '';
    this.infoErrorEl.classList.remove('auth-form__error--success');

    if (this.pendingOtpPhone && typedPhone !== this.pendingOtpPhone) {
      this.authService.clearPhoneChangeOtp();
      this.pendingOtpPhone = '';
      this.infoOtpBox.hidden = true;
      this.infoOtpHintEl.textContent = '';
      this.infoOtpCodeInput.value = '';
    }
    this.#syncSendOtpButtonState();
  }

  async #handleSendPhoneOtp() {
    const typedPhone = this.infoEditPhoneInput.value.trim();
    this.infoErrorEl.textContent = '';
    this.infoErrorEl.classList.remove('auth-form__error--success');

    const res = await this.authService.requestPhoneChangeOtp(typedPhone);
    if (!res.ok) {
      this.infoErrorEl.textContent = res.message;
      this.infoEditPhoneInput.focus();
      return;
    }

    this.pendingOtpPhone = typedPhone;
    this.infoOtpBox.hidden = false;
    this.infoOtpHintEl.textContent = res.hint;
    this.infoOtpCodeInput.value = '';
    this.#startPhoneOtpCountdown();
    this.infoOtpCodeInput.focus();
  }

  async #handleVerifyPhoneOtp() {
    const typedPhone = this.infoEditPhoneInput.value.trim();
    this.infoErrorEl.textContent = '';
    this.infoErrorEl.classList.remove('auth-form__error--success');

    const res = await this.authService.confirmPhoneChangeOtp({
      newPhone: typedPhone,
      code: this.infoOtpCodeInput.value,
    });

    if (!res.ok) {
      if (res.expired) {
        this.infoOtpBox.hidden = true;
        this.infoOtpHintEl.textContent = '';
        this.infoOtpCodeInput.value = '';
        this.pendingOtpPhone = '';
      }
      this.infoErrorEl.textContent = res.message;
      this.infoOtpCodeInput.focus();
      return;
    }

    this.#resetPhoneOtpState();
    this.#renderPersonalInfoDisplay();
    this.infoErrorEl.textContent = res.message;
    this.infoErrorEl.classList.add('auth-form__error--success');
  }

  #startPhoneOtpCountdown() {
    this.#stopPhoneOtpCountdown();
    this.phoneOtpRemainingSeconds = PHONE_OTP_COOLDOWN_SECONDS;
    this.#syncSendOtpButtonState();

    this.phoneOtpTimerId = window.setInterval(() => {
      this.phoneOtpRemainingSeconds -= 1;
      if (this.phoneOtpRemainingSeconds <= 0) {
        this.#stopPhoneOtpCountdown();
      }
      this.#syncSendOtpButtonState();
    }, 1000);
  }

  #stopPhoneOtpCountdown() {
    if (this.phoneOtpTimerId !== null) {
      window.clearInterval(this.phoneOtpTimerId);
      this.phoneOtpTimerId = null;
    }
    this.phoneOtpRemainingSeconds = 0;
  }

  #syncSendOtpButtonState() {
    if (!this.infoSendOtpBtn) return;
    if (this.phoneOtpRemainingSeconds > 0) {
      this.infoSendOtpBtn.disabled = true;
      this.infoSendOtpBtn.textContent = `${this.phoneOtpRemainingSeconds}s`;
      return;
    }

    this.infoSendOtpBtn.textContent = 'Gửi mã';
    const user = this.authService.currentUser;
    const typedPhone = this.infoEditPhoneInput.value.trim();
    const canSend =
      Boolean(user) &&
      this.authService.isValidPhone(typedPhone) &&
      typedPhone !== user.phone;
    this.infoSendOtpBtn.disabled = !canSend;
  }

  #resetPhoneOtpState() {
    this.#stopPhoneOtpCountdown();
    this.authService.clearPhoneChangeOtp();
    this.pendingOtpPhone = '';
    if (this.infoOtpBox) this.infoOtpBox.hidden = true;
    if (this.infoOtpHintEl) this.infoOtpHintEl.textContent = '';
    if (this.infoOtpCodeInput) this.infoOtpCodeInput.value = '';
    this.#syncSendOtpButtonState();
  }

  async #handlePersonalInfoSave(event) {
    event.preventDefault();
    const user = this.authService.currentUser;
    const typedPhone = this.infoEditPhoneInput.value.trim();

    if (user && typedPhone !== user.phone) {
      this.infoErrorEl.classList.remove('auth-form__error--success');
      this.infoErrorEl.textContent =
        'Vui lòng bấm Gửi mã và xác nhận OTP để thay đổi số điện thoại.';
      if (!this.infoOtpBox.hidden) {
        this.infoOtpCodeInput.focus();
      } else if (!this.infoSendOtpBtn.disabled) {
        this.infoSendOtpBtn.focus();
      } else {
        this.infoEditPhoneInput.focus();
      }
      return;
    }

    const formData = new FormData(this.infoForm);
    const result = await this.authService.updateProfile({
      name: this.infoEditNameInput.value,
      gender: String(formData.get('editGender') || 'Nam'),
      phone: typedPhone,
    });

    if (!result.ok) {
      this.infoErrorEl.classList.remove('auth-form__error--success');
      this.infoErrorEl.textContent = result.message;
      if (result.field === 'phone') this.infoEditPhoneInput.focus();
      else this.infoEditNameInput.focus();
      return;
    }

    this.#renderPersonalInfoDisplay();
    this.#setPersonalInfoEditing(false);
    this.infoStatusEl.textContent = result.message;
    this.infoBackBtn.focus();
  }

  async #handleSendChangePwOtp() {
    this.cpwErrorEl.textContent = '';
    this.cpwErrorEl.classList.remove('auth-form__error--success');

    const res = await this.authService.requestAccountPasswordOtp();
    if (!res.ok) {
      this.cpwErrorEl.textContent = res.message;
      return;
    }

    this.cpwOtpVerified = false;
    this.cpwOtpBox.hidden = false;
    this.cpwOtpHintEl.textContent = res.hint;
    this.cpwOtpCodeInput.value = '';
    this.cpwFields.hidden = true;
    this.cpwFields.disabled = true;
    this.cpwSubmitBtn.hidden = true;
    this.#startChangePwOtpCountdown();
    this.cpwOtpCodeInput.focus();
  }

  async #handleVerifyChangePwOtp() {
    this.cpwErrorEl.textContent = '';
    this.cpwErrorEl.classList.remove('auth-form__error--success');

    const res = await this.authService.verifyAccountPasswordOtp(this.cpwOtpCodeInput.value);
    if (!res.ok) {
      if (res.expired) {
        this.cpwOtpBox.hidden = true;
        this.cpwOtpHintEl.textContent = '';
        this.cpwOtpCodeInput.value = '';
      }
      this.cpwErrorEl.textContent = res.message;
      this.cpwOtpCodeInput.focus();
      return;
    }

    this.#stopChangePwOtpCountdown();
    this.cpwOtpVerified = true;
    this.cpwOtpBox.hidden = true;
    this.cpwSendOtpBtn.textContent = 'Đã xác nhận';
    this.cpwSendOtpBtn.disabled = true;
    this.cpwFields.hidden = false;
    this.cpwFields.disabled = false;
    this.cpwSubmitBtn.hidden = false;
    this.cpwErrorEl.textContent = res.message;
    this.cpwErrorEl.classList.add('auth-form__error--success');
    this.cpwNewPasswordInput.focus();
  }

  async #handleChangePwSubmit(event) {
    event.preventDefault();
    if (this.cpwSubmitBtn.disabled) return;

    this.cpwErrorEl.textContent = '';
    this.cpwErrorEl.classList.remove('auth-form__error--success');

    if (!this.cpwOtpVerified) {
      this.cpwErrorEl.textContent = 'Vui lòng gửi và xác nhận OTP trước khi đổi mật khẩu.';
      return;
    }

    this.cpwSubmitBtn.disabled = true;
    try {
      const res = await this.authService.changePasswordAfterOtp({
        newPassword: this.cpwNewPasswordInput.value,
        confirmPassword: this.cpwConfirmPasswordInput.value,
      });

      if (!res.ok) {
        if (res.expired) {
          this.#resetChangePasswordState();
        } else if (res.field === 'confirmPassword') {
          this.cpwConfirmPasswordInput.focus();
        } else {
          this.cpwNewPasswordInput.focus();
        }
        this.cpwErrorEl.textContent = res.message;
        return;
      }

      this.setMode(ACCOUNT_MODES.RESET_SUCCESS);
      this.resetSuccessMessageEl.textContent = res.message;
      this.resetSuccessLoginBtn.focus();
    } catch {
      this.cpwErrorEl.textContent = 'Chưa thể đổi mật khẩu. Vui lòng thử lại.';
    } finally {
      this.cpwSubmitBtn.disabled = false;
    }
  }

  #startChangePwOtpCountdown() {
    this.#stopChangePwOtpCountdown();
    this.cpwOtpRemainingSeconds = PHONE_OTP_COOLDOWN_SECONDS;
    this.#syncChangePwSendBtn();

    this.cpwOtpTimerId = window.setInterval(() => {
      this.cpwOtpRemainingSeconds -= 1;
      if (this.cpwOtpRemainingSeconds <= 0) {
        this.#stopChangePwOtpCountdown();
      }
      this.#syncChangePwSendBtn();
    }, 1000);
  }

  #stopChangePwOtpCountdown() {
    if (this.cpwOtpTimerId !== null) {
      window.clearInterval(this.cpwOtpTimerId);
      this.cpwOtpTimerId = null;
    }
    this.cpwOtpRemainingSeconds = 0;
  }

  #syncChangePwSendBtn() {
    if (!this.cpwSendOtpBtn) return;
    if (this.cpwOtpVerified) {
      this.cpwSendOtpBtn.disabled = true;
      this.cpwSendOtpBtn.textContent = 'Đã xác nhận';
      return;
    }
    if (this.cpwOtpRemainingSeconds > 0) {
      this.cpwSendOtpBtn.disabled = true;
      this.cpwSendOtpBtn.textContent = `${this.cpwOtpRemainingSeconds}s`;
      return;
    }
    this.cpwSendOtpBtn.disabled = false;
    this.cpwSendOtpBtn.textContent = 'Gửi mã';
  }

  #resetChangePasswordState() {
    this.#stopChangePwOtpCountdown();
    this.authService.clearAccountPasswordOtp();
    this.cpwOtpVerified = false;
    if (this.changePwForm) this.changePwForm.reset();
    if (this.cpwPhoneInput) {
      this.cpwPhoneInput.value = this.authService.currentUser?.phone || '';
    }
    if (this.cpwOtpBox) this.cpwOtpBox.hidden = true;
    if (this.cpwOtpHintEl) this.cpwOtpHintEl.textContent = '';
    if (this.cpwFields) {
      this.cpwFields.hidden = true;
      this.cpwFields.disabled = true;
    }
    if (this.cpwSubmitBtn) this.cpwSubmitBtn.hidden = true;
    if (this.cpwErrorEl) {
      this.cpwErrorEl.textContent = '';
      this.cpwErrorEl.classList.remove('auth-form__error--success');
    }
    this.#syncChangePwSendBtn();
  }

  async #handleSignupResendOtp() {
    this.signupOtpErrorEl.textContent = '';
    const res = await this.authService.resendSignupOtp();
    if (!res.ok) {
      this.setMode(ACCOUNT_MODES.SIGNUP);
      this.authErrorEl.textContent = res.message;
      this.phoneInput.focus();
      return;
    }

    this.signupOtpHintEl.textContent = res.hint;
    this.signupOtpCodeInput.value = '';
    this.#startSignupOtpCountdown();
    this.signupOtpCodeInput.focus();
  }

  async #handleSignupOtpSubmit(event) {
    event.preventDefault();
    if (this.signupOtpSubmitBtn.disabled) return;

    this.signupOtpErrorEl.textContent = '';
    this.signupOtpSubmitBtn.disabled = true;
    try {
      const res = await this.authService.confirmSignupOtp(this.signupOtpCodeInput.value);

      if (!res.ok) {
        if (res.expired) {
          this.setMode(ACCOUNT_MODES.SIGNUP);
          this.authErrorEl.textContent = res.message;
          this.passwordInput.focus();
        } else {
          this.signupOtpErrorEl.textContent = res.message;
          this.signupOtpCodeInput.focus();
        }
        return;
      }

      this.setMode(ACCOUNT_MODES.SIGNUP_SUCCESS);
      this.signupSuccessMessageEl.textContent = res.message;
      this.signupSuccessContinueBtn.focus();
    } finally {
      this.signupOtpSubmitBtn.disabled = false;
    }
  }

  #handleSignupSuccessContinue() {
    if (this.checkoutPending && this.modal.isOpen) {
      this.checkoutPending = false;
      this.modal.close();
      this.eventBus.emit('checkout:authenticated');
      return;
    }

    this.setMode(ACCOUNT_MODES.PROFILE);
    this.titleEl.focus();
  }

  #startSignupOtpCountdown() {
    this.#stopSignupOtpCountdown();
    this.signupOtpRemainingSeconds = PHONE_OTP_COOLDOWN_SECONDS;
    this.#syncSignupResendBtn();

    this.signupOtpTimerId = window.setInterval(() => {
      this.signupOtpRemainingSeconds -= 1;
      if (this.signupOtpRemainingSeconds <= 0) {
        this.#stopSignupOtpCountdown();
      }
      this.#syncSignupResendBtn();
    }, 1000);
  }

  #stopSignupOtpCountdown() {
    if (this.signupOtpTimerId !== null) {
      window.clearInterval(this.signupOtpTimerId);
      this.signupOtpTimerId = null;
    }
    this.signupOtpRemainingSeconds = 0;
  }

  #syncSignupResendBtn() {
    if (!this.signupResendOtpBtn) return;
    if (this.signupOtpRemainingSeconds > 0) {
      this.signupResendOtpBtn.disabled = true;
      this.signupResendOtpBtn.textContent = `${this.signupOtpRemainingSeconds}s`;
      return;
    }
    this.signupResendOtpBtn.disabled = false;
    this.signupResendOtpBtn.textContent = 'Gửi lại';
  }

  #resetSignupOtpState() {
    this.#stopSignupOtpCountdown();
    this.authService.clearSignupOtp();
    if (this.signupOtpForm) this.signupOtpForm.reset();
    if (this.signupOtpHintEl) this.signupOtpHintEl.textContent = '';
    if (this.signupOtpErrorEl) this.signupOtpErrorEl.textContent = '';
    this.#syncSignupResendBtn();
  }

  #handleModalClose() {
    this.checkoutPending = false;
    this.lastRecoveredPhone = '';
    this.authForm.reset();
    this.infoForm.reset();
    this.infoStatusEl.textContent = '';
    this.#setPersonalInfoEditing(false);
    this.addressForm.reset();
    this.addressStatusEl.textContent = '';
    this.pendingMapLocation = null;
    this.#setAddressViewState('list');
    this.#resetSignupOtpState();
    this.#resetChangePasswordState();
    this.#resetRecoveryFormState();
  }

  #renderAddressesList() {
    const addresses = this.addressService.getCurrentUserAddresses();
    if (addresses.length === 0) {
      this.addressListEl.replaceChildren(
        createElement('p', {
          className: 'orders-view__empty',
          text: 'Bạn chưa có địa chỉ giao hàng nào.',
        })
      );
      return;
    }

    const cards = addresses.map(addr =>
      createElement(
        'article',
        { className: `address-card${addr.isDefault ? ' address-card--default' : ''}` },
        [
          createElement('div', { className: 'address-card__head' }, [
            createElement('p', { className: 'address-card__contact', text: addr.contactSummary }),
            addr.isDefault
              ? createElement('span', { className: 'address-card__badge', text: 'Mặc định' })
              : null,
          ]),
          createElement('p', { className: 'address-card__detail', text: addr.fullAddress }),
          createElement('div', { className: 'address-card__actions' }, [
            !addr.isDefault
              ? createElement('button', {
                  className: 'text-link',
                  text: 'Đặt làm mặc định',
                  attrs: { type: 'button' },
                  dataset: { addressSetDefault: addr.id },
                })
              : null,
            createElement('button', {
              className: 'text-link',
              text: 'Xóa',
              attrs: { type: 'button' },
              dataset: { addressDelete: addr.id },
            }),
          ]),
        ]
      )
    );

    this.addressListEl.replaceChildren(...cards);
  }

  #populateNewAddressForm() {
    this.addressForm.reset();
    this.addressErrorEl.textContent = '';
    this.addressDefaultToggle.checked = false;
  }

  /**
   * @param {'list' | 'form' | 'map'} viewState
   */
  #setAddressViewState(viewState) {
    this.addressesDisplayEl.hidden = viewState !== 'list';
    this.addressForm.hidden = viewState !== 'form';
    this.addressMapViewEl.hidden = viewState !== 'map';
    this.addressErrorEl.textContent = '';
    if (this.mode !== ACCOUNT_MODES.ADDRESSES) return;

    if (viewState === 'form') {
      this.titleEl.textContent = 'Thêm địa chỉ mới';
    } else if (viewState === 'map') {
      this.titleEl.textContent = 'Chọn vị trí trên bản đồ';
    } else {
      this.titleEl.textContent = MODE_TITLES[ACCOUNT_MODES.ADDRESSES];
    }
  }

  #openAddressMapView() {
    this.pendingMapLocation = null;
    this.addressMapErrorEl.textContent = '';
    this.addressMapApplyBtn.disabled = true;

    const initialQuery = [this.addressDetailInput.value, this.addressProvinceInput.value]
      .filter(Boolean)
      .join(', ');
    this.addressMapQueryInput.value = initialQuery;
    this.addressMapSuggestions.close();

    this.#setAddressViewState('map');
    this.interactiveMap.reset();
    this.addressMapQueryInput.focus();
  }

  async #handleMapSpotClicked(lat, lng) {
    const seq = ++this.mapRequestSeq;
    this.addressMapErrorEl.textContent = '';
    this.addressMapSuggestions.close();
    this.addressMapQueryInput.value = `Đang lấy địa chỉ tại ${lat}, ${lng}...`;
    this.addressMapApplyBtn.disabled = true;

    try {
      const resolved = await this.mapLocationService.resolveByCoordinates(lat, lng);
      if (seq !== this.mapRequestSeq) return;
      this.#setResolvedMapLocation(resolved, { moveMap: false });
    } catch (error) {
      if (seq !== this.mapRequestSeq) return;
      this.addressMapQueryInput.value = '';
      this.addressMapErrorEl.textContent =
        error instanceof Error ? error.message : 'Không thể dịch tọa độ vừa chọn.';
    }
  }

  async #handleLocateGps() {
    const seq = ++this.mapRequestSeq;
    this.addressMapErrorEl.textContent = '';
    this.addressMapSuggestions.close();
    this.addressMapQueryInput.value = 'Đang định vị vị trí của bạn...';
    this.addressMapApplyBtn.disabled = true;

    try {
      const resolved = await this.mapLocationService.locateCurrentPosition();
      if (seq !== this.mapRequestSeq) return;
      this.#setResolvedMapLocation(resolved, { moveMap: true });
    } catch (error) {
      if (seq !== this.mapRequestSeq) return;
      this.addressMapQueryInput.value = '';
      this.addressMapErrorEl.textContent =
        error instanceof Error ? error.message : 'Không thể định vị vị trí hiện tại.';
    }
  }

  async #handleMapLookup() {
    this.addressMapSuggestions.close();
    const seq = ++this.mapRequestSeq;
    this.addressMapErrorEl.textContent = '';
    this.addressMapLookupBtn.disabled = true;
    this.addressMapLookupBtn.textContent = '...';

    try {
      const resolved = await this.mapLocationService.resolveInput(this.addressMapQueryInput.value);
      if (seq !== this.mapRequestSeq) return;
      this.#setResolvedMapLocation(resolved, { moveMap: true });
    } catch (error) {
      if (seq !== this.mapRequestSeq) return;
      this.addressMapErrorEl.textContent =
        error instanceof Error ? error.message : 'Không tìm thấy vị trí phù hợp.';
    } finally {
      this.addressMapLookupBtn.disabled = false;
      this.addressMapLookupBtn.textContent = 'Tìm';
    }
  }

  #setResolvedMapLocation(resolved, { moveMap = true } = {}) {
    this.pendingMapLocation = resolved;
    if (moveMap && Number.isFinite(resolved.lat) && Number.isFinite(resolved.lng)) {
      this.interactiveMap.setCenter(resolved.lat, resolved.lng, { zoom: 16, pin: true });
    }
    this.addressMapSuggestions.close();
    this.addressMapQueryInput.value = this.mapLocationService.formatAddressText(resolved);
    this.addressMapApplyBtn.disabled = false;
  }

  #applyMapLocation() {
    if (!this.pendingMapLocation) return;
    if (this.pendingMapLocation.provinceCity) {
      this.addressProvinceInput.value = this.pendingMapLocation.provinceCity;
    }
    if (this.pendingMapLocation.detailAddress) {
      this.addressDetailInput.value = this.pendingMapLocation.detailAddress;
    }
    this.#setAddressViewState('form');
    this.addressDetailInput.focus();
  }

  async #handleAddressSave(event) {
    event.preventDefault();
    this.addressErrorEl.textContent = '';

    const result = await this.addressService.addAddress({
      provinceCity: this.addressProvinceInput.value,
      detailAddress: this.addressDetailInput.value,
      contactName: this.addressContactNameInput.value,
      contactPhone: this.addressContactPhoneInput.value,
      isDefault: this.addressDefaultToggle.checked,
    });

    if (!result.ok) {
      this.addressErrorEl.textContent = result.message;
      const fieldTargets = {
        provinceCity: this.addressProvinceInput,
        detailAddress: this.addressDetailInput,
        contactName: this.addressContactNameInput,
        contactPhone: this.addressContactPhoneInput,
      };
      (fieldTargets[result.field] || this.addressProvinceInput).focus();
      return;
    }

    this.#setAddressViewState('list');
    this.#renderAddressesList();
    this.addressStatusEl.textContent = result.message;
    this.addressesBackBtn.focus();
  }
}
