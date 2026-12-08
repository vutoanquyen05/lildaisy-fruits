import { createElement } from '../../utils/dom.js';
import { InteractiveMapController } from './InteractiveMapController.js';

function createChevronRightIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'm9 6 6 6-6 6');
  svg.append(path);
  return svg;
}

/**
 * CheckoutAddressFormView — Form thêm địa chỉ mới ngay trong luồng xác nhận đặt hàng,
 * giữ nguyên đầy đủ 2 mục, nút bật/tắt mặc định tắt và bản đồ chọn vị trí.
 *
 * @param {object} params
 * @param {import('../../domain/services/AddressService.js').AddressService} params.addressService
 * @param {import('../../domain/services/MapLocationService.js').MapLocationService} params.mapLocationService
 * @param {() => void} params.onCancel
 * @param {(address: import('../../domain/models/Address.js').Address) => void} params.onSaved
 */
export function renderCheckoutAddressFormView({
  addressService,
  mapLocationService,
  onCancel,
  onSaved,
}) {
  const titleEl = createElement('h2', {
    className: 'modal__title',
    text: 'Thêm địa chỉ mới',
    attrs: { id: 'shop-modal-title', tabindex: '-1' },
  });

  const provinceInput = createElement('input', {
    className: 'auth-form__input address-input-action__input',
    attrs: {
      type: 'text',
      name: 'provinceCity',
      autocomplete: 'off',
      'aria-label': 'Tỉnh/Thành phố',
      placeholder: 'Tỉnh/Thành phố',
      required: true,
    },
    dataset: { checkoutAddrProvince: '' },
  });

  const mapOpenBtn = createElement(
    'button',
    {
      className: 'address-input-action__btn',
      attrs: {
        type: 'button',
        'aria-label': 'Chọn vị trí trên bản đồ',
        title: 'Chọn vị trí trên bản đồ',
      },
      dataset: { checkoutAddrMapOpen: '' },
    },
    [createChevronRightIcon()]
  );

  const detailInput = createElement('input', {
    className: 'auth-form__input',
    attrs: {
      type: 'text',
      name: 'detailAddress',
      autocomplete: 'off',
      'aria-label': 'Phường/Xã, tên đường, tòa nhà, số nhà',
      placeholder: 'Phường/Xã, tên đường, tòa nhà, số nhà',
      required: true,
    },
    dataset: { checkoutAddrDetail: '' },
  });

  const contactNameInput = createElement('input', {
    className: 'auth-form__input',
    attrs: {
      type: 'text',
      name: 'contactName',
      autocomplete: 'off',
      'aria-label': 'Họ và tên',
      placeholder: 'Họ và tên',
      required: true,
    },
    dataset: { checkoutAddrName: '' },
  });

  const contactPhoneInput = createElement('input', {
    className: 'auth-form__input',
    attrs: {
      type: 'tel',
      inputmode: 'numeric',
      name: 'contactPhone',
      autocomplete: 'off',
      pattern: '0[0-9]{9}',
      'aria-label': 'Số điện thoại',
      placeholder: 'Số điện thoại',
      required: true,
    },
    dataset: { checkoutAddrPhone: '' },
  });

  contactPhoneInput.addEventListener('input', () => {
    contactPhoneInput.value = contactPhoneInput.value.replace(/[^0-9]/g, '').slice(0, 10);
  });

  const defaultToggle = createElement('input', {
    className: 'address-toggle__input',
    attrs: {
      type: 'checkbox',
      role: 'switch',
      name: 'isDefault',
      id: 'checkout-addr-default-toggle',
    },
    dataset: { checkoutAddrDefault: '' },
  });
  defaultToggle.checked = false;

  const formErrorEl = createElement('p', {
    className: 'auth-form__error',
    attrs: { role: 'alert' },
    dataset: { checkoutAddrError: '' },
  });

  const cancelBtn = createElement('button', {
    className: 'button button--secondary',
    text: 'Quay lại',
    attrs: { type: 'button' },
  });
  cancelBtn.addEventListener('click', onCancel);

  const saveBtn = createElement('button', {
    className: 'button',
    text: 'Lưu địa chỉ',
    attrs: { type: 'submit' },
    dataset: { checkoutAddrSave: '' },
  });

  const formEl = createElement('form', { className: 'auth-form', attrs: { novalidate: true } }, [
    createElement('fieldset', { className: 'otp-box' }, [
      createElement('legend', { className: 'otp-box__legend', text: 'Địa chỉ' }),
      createElement('div', { className: 'auth-form__group' }, [
        createElement('div', { className: 'address-input-action' }, [provinceInput, mapOpenBtn]),
      ]),
      createElement('div', { className: 'auth-form__group' }, [detailInput]),
    ]),
    createElement('fieldset', { className: 'otp-box' }, [
      createElement('legend', { className: 'otp-box__legend', text: 'Thông tin liên hệ' }),
      createElement('div', { className: 'auth-form__group' }, [contactNameInput]),
      createElement('div', { className: 'auth-form__group' }, [contactPhoneInput]),
    ]),
    createElement('label', { className: 'address-toggle', attrs: { for: 'checkout-addr-default-toggle' } }, [
      createElement('span', { className: 'address-toggle__label', text: 'Đặt làm địa chỉ mặc định' }),
      createElement('span', { className: 'address-toggle__control' }, [
        defaultToggle,
        createElement('span', { className: 'address-toggle__slider', attrs: { 'aria-hidden': 'true' } }),
      ]),
    ]),
    formErrorEl,
    createElement('div', { className: 'personal-info__actions' }, [cancelBtn, saveBtn]),
  ]);

  // Màn hình bản đồ chọn vị trí
  let pendingMapLocation = null;
  let mapRequestSeq = 0;

  const gpsBtn = createElement('button', {
    className: 'button button--secondary button--compact',
    text: 'Lấy vị trí hiện tại',
    attrs: { type: 'button' },
    dataset: { checkoutAddrGps: '' },
  });
  const mapQueryInput = createElement('input', {
    className: 'auth-form__input',
    attrs: {
      type: 'text',
      placeholder: 'Nhập địa chỉ, tọa độ hoặc dán link Google Maps...',
      'aria-label': 'Tìm vị trí hoặc dán tọa độ bản đồ',
    },
    dataset: { checkoutAddrMapQuery: '' },
  });
  const mapLookupBtn = createElement('button', {
    className: 'button button--compact auth-form__inline-btn',
    text: 'Tìm',
    attrs: { type: 'button' },
    dataset: { checkoutAddrMapLookup: '' },
  });
  const mapCanvas = createElement('div', {
    className: 'address-map__canvas',
    dataset: { checkoutAddrMapCanvas: '' },
  });
  const mapPreviewEl = createElement('p', {
    className: 'address-map__preview',
    attrs: { hidden: true },
    dataset: { checkoutAddrMapPreview: '' },
  });
  const mapErrorEl = createElement('p', {
    className: 'auth-form__error',
    attrs: { role: 'alert' },
  });
  const mapBackBtn = createElement('button', {
    className: 'button button--secondary',
    text: 'Quay lại',
    attrs: { type: 'button' },
  });
  const mapApplyBtn = createElement('button', {
    className: 'button',
    text: 'Dùng vị trí này',
    attrs: { type: 'button', disabled: true },
    dataset: { checkoutAddrMapApply: '' },
  });

  const mapViewEl = createElement('div', { className: 'address-map', attrs: { hidden: true } }, [
    createElement('div', { className: 'address-map__controls' }, [gpsBtn]),
    createElement('div', { className: 'auth-form__inline-row' }, [mapQueryInput, mapLookupBtn]),
    mapCanvas,
    mapPreviewEl,
    mapErrorEl,
    createElement('div', { className: 'personal-info__actions' }, [mapBackBtn, mapApplyBtn]),
  ]);

  const setResolved = (resolved, moveMap) => {
    pendingMapLocation = resolved;
    if (moveMap && Number.isFinite(resolved.lat) && Number.isFinite(resolved.lng)) {
      interactiveMap.setCenter(resolved.lat, resolved.lng, { zoom: 16, pin: true });
    }
    mapPreviewEl.hidden = false;
    mapPreviewEl.textContent = [
      resolved.provinceCity ? `Tỉnh/Thành phố: ${resolved.provinceCity}` : '',
      resolved.detailAddress ? `Chi tiết: ${resolved.detailAddress}` : '',
    ]
      .filter(Boolean)
      .join(' — ');
    mapApplyBtn.disabled = false;
  };

  const interactiveMap = new InteractiveMapController(mapCanvas, {
    onPickLocation: async ({ lat, lng }) => {
      const seq = ++mapRequestSeq;
      mapErrorEl.textContent = '';
      mapPreviewEl.hidden = false;
      mapPreviewEl.textContent = `Đang lấy địa chỉ tại ${lat}, ${lng}...`;
      mapApplyBtn.disabled = true;
      try {
        const resolved = await mapLocationService.resolveByCoordinates(lat, lng);
        if (seq !== mapRequestSeq) return;
        setResolved(resolved, false);
      } catch (error) {
        if (seq !== mapRequestSeq) return;
        mapPreviewEl.hidden = true;
        mapErrorEl.textContent =
          error instanceof Error ? error.message : 'Không thể dịch tọa độ vừa chọn.';
      }
    },
  });

  const showMapView = open => {
    formEl.hidden = open;
    mapViewEl.hidden = !open;
    titleEl.textContent = open ? 'Chọn vị trí trên bản đồ' : 'Thêm địa chỉ mới';
    if (open) {
      pendingMapLocation = null;
      mapErrorEl.textContent = '';
      mapPreviewEl.hidden = true;
      mapApplyBtn.disabled = true;
      mapQueryInput.value = [detailInput.value, provinceInput.value].filter(Boolean).join(', ');
      interactiveMap.reset();
      gpsBtn.focus();
    } else {
      provinceInput.focus();
    }
  };

  mapOpenBtn.addEventListener('click', () => showMapView(true));
  mapBackBtn.addEventListener('click', () => showMapView(false));

  gpsBtn.addEventListener('click', async () => {
    const seq = ++mapRequestSeq;
    mapErrorEl.textContent = '';
    gpsBtn.disabled = true;
    gpsBtn.textContent = 'Đang định vị...';
    try {
      const resolved = await mapLocationService.locateCurrentPosition();
      if (seq === mapRequestSeq) setResolved(resolved, true);
    } catch (error) {
      if (seq === mapRequestSeq) {
        mapErrorEl.textContent =
          error instanceof Error ? error.message : 'Không thể định vị vị trí hiện tại.';
      }
    } finally {
      gpsBtn.disabled = false;
      gpsBtn.textContent = 'Lấy vị trí hiện tại';
    }
  });

  const runLookup = async () => {
    const seq = ++mapRequestSeq;
    mapErrorEl.textContent = '';
    mapLookupBtn.disabled = true;
    mapLookupBtn.textContent = '...';
    try {
      const resolved = await mapLocationService.resolveInput(mapQueryInput.value);
      if (seq === mapRequestSeq) setResolved(resolved, true);
    } catch (error) {
      if (seq === mapRequestSeq) {
        mapErrorEl.textContent =
          error instanceof Error ? error.message : 'Không tìm thấy vị trí phù hợp.';
      }
    } finally {
      mapLookupBtn.disabled = false;
      mapLookupBtn.textContent = 'Tìm';
    }
  };

  mapLookupBtn.addEventListener('click', runLookup);
  mapQueryInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runLookup();
    }
  });

  mapApplyBtn.addEventListener('click', () => {
    if (!pendingMapLocation) return;
    if (pendingMapLocation.provinceCity) provinceInput.value = pendingMapLocation.provinceCity;
    if (pendingMapLocation.detailAddress) detailInput.value = pendingMapLocation.detailAddress;
    showMapView(false);
    detailInput.focus();
  });

  formEl.addEventListener('submit', async event => {
    event.preventDefault();
    formErrorEl.textContent = '';

    const result = await addressService.addAddress({
      provinceCity: provinceInput.value,
      detailAddress: detailInput.value,
      contactName: contactNameInput.value,
      contactPhone: contactPhoneInput.value,
      isDefault: defaultToggle.checked,
    });

    if (!result.ok) {
      formErrorEl.textContent = result.message;
      const targets = {
        provinceCity: provinceInput,
        detailAddress: detailInput,
        contactName: contactNameInput,
        contactPhone: contactPhoneInput,
      };
      (targets[result.field] || provinceInput).focus();
      return;
    }

    onSaved(result.address);
  });

  const wrapper = createElement('div', { className: 'addresses-view' }, [
    titleEl,
    formEl,
    mapViewEl,
  ]);

  return {
    element: wrapper,
    destroy: () => interactiveMap.destroy(),
  };
}
