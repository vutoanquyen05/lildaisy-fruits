import { createElement } from '../../utils/dom.js';

function createPinSuggestionIcon() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'address-map__suggestion-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z');
  const dot = document.createElementNS(svgNS, 'circle');
  dot.setAttribute('cx', '12');
  dot.setAttribute('cy', '10');
  dot.setAttribute('r', '2.5');
  svg.append(path, dot);
  return svg;
}

/**
 * attachMapSearchSuggestions — Gắn danh sách gợi ý địa điểm trực tiếp khi gõ
 * (hiển thị các địa chỉ liên quan trùng khớp ở dưới ô tìm kiếm giống Google Maps).
 *
 * @param {object} params
 * @param {HTMLInputElement} params.inputEl
 * @param {HTMLElement} params.containerEl
 * @param {import('../../domain/services/MapLocationService.js').MapLocationService} params.mapLocationService
 * @param {() => { lat: number, lng: number } | null} [params.getBiasCenter]
 * @param {(resolved: any, displayTitle: string) => void} params.onSelect
 * @returns {{ close: () => void, destroy: () => void }}
 */
export function attachMapSearchSuggestions({
  inputEl,
  containerEl,
  mapLocationService,
  getBiasCenter = null,
  onSelect,
}) {
  const menuEl = createElement('div', {
    className: 'address-map__suggestions',
    attrs: { role: 'listbox', hidden: true },
    dataset: { mapSuggestions: '' },
  });
  containerEl.append(menuEl);

  let debounceTimer = null;
  let activeAbort = null;
  let items = [];
  let activeIndex = -1;
  let suppressNextFocusSearch = false;

  const close = () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    items = [];
    activeIndex = -1;
    menuEl.hidden = true;
    menuEl.replaceChildren();
  };

  const highlightActive = () => {
    const buttons = menuEl.querySelectorAll('.address-map__suggestion');
    buttons.forEach((btn, idx) => {
      const selected = idx === activeIndex;
      btn.classList.toggle('address-map__suggestion--active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
  };

  const pickItem = item => {
    const formatted =
      mapLocationService.formatAddressText?.(item.resolved) ||
      [item.title, item.subtitle].filter(Boolean).join(', ');
    suppressNextFocusSearch = true;
    inputEl.value = formatted;
    close();
    onSelect(item.resolved, formatted);
  };

  const renderItems = nextItems => {
    items = nextItems;
    activeIndex = -1;
    if (!items.length) {
      menuEl.hidden = true;
      menuEl.replaceChildren();
      return;
    }

    const buttons = items.map(item => {
      const btn = createElement(
        'button',
        {
          className: 'address-map__suggestion',
          attrs: { type: 'button', role: 'option', 'aria-selected': 'false' },
          dataset: { mapSuggestionItem: '' },
        },
        [
          createPinSuggestionIcon(),
          createElement('span', { className: 'address-map__suggestion-body' }, [
            createElement('span', { className: 'address-map__suggestion-title', text: item.title }),
            item.subtitle
              ? createElement('span', {
                  className: 'address-map__suggestion-sub',
                  text: item.subtitle,
                })
              : null,
          ]),
        ]
      );
      btn.addEventListener('mousedown', event => {
        event.preventDefault();
        pickItem(item);
      });
      return btn;
    });

    menuEl.replaceChildren(...buttons);
    menuEl.hidden = false;
  };

  const fetchSuggestions = (delayMs = 200) => {
    const val = inputEl.value.trim();
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }

    if (val.length < 2) {
      close();
      return;
    }

    debounceTimer = window.setTimeout(async () => {
      const controller = new AbortController();
      activeAbort = controller;
      const center = typeof getBiasCenter === 'function' ? getBiasCenter() : null;
      try {
        const list = await mapLocationService.suggestPlaces(val, {
          signal: controller.signal,
          centerLat: center?.lat,
          centerLng: center?.lng,
        });
        if (activeAbort !== controller) return;
        renderItems(list);
      } catch {
        if (activeAbort === controller) {
          close();
        }
      }
    }, delayMs);
  };

  const handleInput = () => {
    suppressNextFocusSearch = false;
    fetchSuggestions(200);
  };

  const handleFocus = () => {
    if (suppressNextFocusSearch) {
      suppressNextFocusSearch = false;
      return;
    }
    if (inputEl.value.trim().length >= 2 && menuEl.hidden) {
      fetchSuggestions(120);
    }
  };

  const handleKeydown = event => {
    if (menuEl.hidden || !items.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeIndex = (activeIndex + 1) % items.length;
      highlightActive();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
      highlightActive();
    } else if (event.key === 'Enter' && activeIndex >= 0 && items[activeIndex]) {
      event.preventDefault();
      event.stopImmediatePropagation();
      pickItem(items[activeIndex]);
    } else if (event.key === 'Escape') {
      close();
    }
  };

  const handleOutsideClick = event => {
    if (!containerEl.contains(/** @type {Node} */ (event.target))) {
      close();
    }
  };

  inputEl.addEventListener('input', handleInput);
  inputEl.addEventListener('focus', handleFocus);
  inputEl.addEventListener('keydown', handleKeydown);
  document.addEventListener('click', handleOutsideClick);

  return {
    close,
    destroy: () => {
      close();
      inputEl.removeEventListener('input', handleInput);
      inputEl.removeEventListener('focus', handleFocus);
      inputEl.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('click', handleOutsideClick);
      menuEl.remove();
    },
  };
}
