import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';

const TILE_SIZE = 256;
const MIN_ZOOM = 5;
const MAX_ZOOM = 20;
const DEFAULT_CENTER = Object.freeze({ lat: 10.776889, lng: 106.700806, zoom: 14 });
const MAP_LAYERS = Object.freeze({
  ROADMAP: 'm',
  HYBRID: 'y',
});

/**
 * InteractiveMapController — Bản đồ Google Maps tương tác đầy đủ thao tác:
 * - Kéo di chuyển, phóng to/thu nhỏ theo đúng vị trí con trỏ chuột (wheel),
 * - Nhấp đúp chuột để phóng to tại điểm nhấn, chạm 2 ngón (pinch-to-zoom),
 * - Phím mũi tên / + / - trên bàn phím,
 * - Chuyển lớp Bản đồ / Vệ tinh (Hybrid), nút Vị trí của tôi trên bản đồ và mở vị trí trong Google Maps.
 */
export class InteractiveMapController extends BaseComponent {
  /**
   * @param {HTMLElement} container
   * @param {object} [options]
   * @param {(coords: { lat: number, lng: number }) => void} [options.onPickLocation]
   * @param {() => void} [options.onLocateRequest]
   */
  constructor(container, { onPickLocation, onLocateRequest } = {}) {
    super(container);
    this.onPickLocation = onPickLocation;
    this.onLocateRequest = onLocateRequest;

    this.centerLat = DEFAULT_CENTER.lat;
    this.centerLng = DEFAULT_CENTER.lng;
    this.zoom = DEFAULT_CENTER.zoom;
    this.layerType = MAP_LAYERS.ROADMAP;
    /** @type {{ lat: number, lng: number } | null} */
    this.pinCoords = null;
    /** @type {Map<string, HTMLImageElement>} */
    this.tileCache = new Map();
    /** @type {Map<number, { x: number, y: number }>} */
    this.activePointers = new Map();
    this.dragState = null;
    this.pinchState = null;
    this.singleClickTimer = null;

    this.root.setAttribute('tabindex', '0');
    this.root.setAttribute(
      'aria-label',
      'Bản đồ Google Maps chọn vị trí. Bấm để thả ghim, nhấp đúp hoặc lăn chuột để phóng to, kéo để di chuyển.'
    );

    this.tilesLayer = createElement('div', { className: 'address-map__tiles' });
    this.pinEl = this.#createPinElement();
    this.zoomControls = this.#createControls();
    this.layerToggleBtn = this.#createLayerToggle();
    this.openExternalLink = this.#createOpenExternalLink();
    this.hintEl = createElement('span', {
      className: 'address-map__hint',
      text: 'Bấm để thả ghim · Nhấp đúp để phóng to',
    });
    this.attribEl = createElement('span', {
      className: 'address-map__attrib',
      text: '© Google Maps',
    });

    this.root.replaceChildren(
      this.tilesLayer,
      this.pinEl,
      this.zoomControls,
      this.layerToggleBtn,
      this.openExternalLink,
      this.hintEl,
      this.attribEl
    );

    this.#bindInteractions();
    this.registerCleanup(() => this.#clearSingleClickTimer());
  }

  /**
   * Đưa tâm bản đồ tới tọa độ mới và đặt ghim nếu cần.
   * @param {number} lat
   * @param {number} lng
   * @param {object} [options]
   * @param {number} [options.zoom]
   * @param {boolean} [options.pin=true]
   */
  setCenter(lat, lng, { zoom, pin = true } = {}) {
    this.centerLat = this.#clampLat(lat);
    this.centerLng = this.#wrapLng(lng);
    if (typeof zoom === 'number') {
      this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    }
    if (pin) {
      this.pinCoords = { lat: this.centerLat, lng: this.centerLng };
    }
    this.render();
  }

  /**
   * Đặt lại về vị trí mặc định chưa ghim.
   */
  reset() {
    this.#clearSingleClickTimer();
    this.centerLat = DEFAULT_CENTER.lat;
    this.centerLng = DEFAULT_CENTER.lng;
    this.zoom = DEFAULT_CENTER.zoom;
    this.pinCoords = null;
    this.render();
  }

  /**
   * Vẽ lại các ô bản đồ Google Maps và vị trí ghim theo kích thước khung hiện tại.
   */
  render() {
    const width = this.root.clientWidth || 440;
    const height = this.root.clientHeight || 240;
    const worldPixels = TILE_SIZE * 2 ** this.zoom;
    const tileCountPerAxis = 2 ** this.zoom;

    const centerX = this.#lngToX(this.centerLng, worldPixels);
    const centerY = this.#latToY(this.centerLat, worldPixels);
    const viewLeft = centerX - width / 2;
    const viewTop = centerY - height / 2;

    const minTileX = Math.floor(viewLeft / TILE_SIZE);
    const maxTileX = Math.floor((viewLeft + width) / TILE_SIZE);
    const minTileY = Math.max(0, Math.floor(viewTop / TILE_SIZE));
    const maxTileY = Math.min(tileCountPerAxis - 1, Math.floor((viewTop + height) / TILE_SIZE));

    const activeKeys = new Set();
    const fragment = document.createDocumentFragment();

    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        const wrappedX = ((tx % tileCountPerAxis) + tileCountPerAxis) % tileCountPerAxis;
        const key = `${this.layerType}/${this.zoom}/${wrappedX}/${ty}/${tx}`;
        activeKeys.add(key);

        let img = this.tileCache.get(key);
        if (!img) {
          const subdomain = ((wrappedX + ty) % 4 + 4) % 4;
          img = createElement('img', {
            className: 'address-map__tile',
            attrs: {
              src: `https://mt${subdomain}.google.com/vt/lyrs=${this.layerType}&hl=vi&x=${wrappedX}&y=${ty}&z=${this.zoom}`,
              alt: '',
              draggable: 'false',
              decoding: 'async',
              referrerpolicy: 'no-referrer',
            },
          });
          this.tileCache.set(key, img);
        }

        img.style.left = `${Math.round(tx * TILE_SIZE - viewLeft)}px`;
        img.style.top = `${Math.round(ty * TILE_SIZE - viewTop)}px`;
        fragment.append(img);
      }
    }

    if (this.tileCache.size > 96) {
      for (const cachedKey of this.tileCache.keys()) {
        if (!activeKeys.has(cachedKey)) {
          this.tileCache.delete(cachedKey);
        }
      }
    }

    this.tilesLayer.replaceChildren(fragment);

    if (this.pinCoords) {
      const pinX = this.#lngToX(this.pinCoords.lng, worldPixels) - viewLeft;
      const pinY = this.#latToY(this.pinCoords.lat, worldPixels) - viewTop;
      this.pinEl.hidden = false;
      this.pinEl.style.left = `${pinX}px`;
      this.pinEl.style.top = `${pinY}px`;
      this.openExternalLink.hidden = false;
      this.openExternalLink.href = `https://www.google.com/maps/search/?api=1&query=${Number(this.pinCoords.lat.toFixed(6))},${Number(this.pinCoords.lng.toFixed(6))}`;
      this.hintEl.hidden = true;
    } else {
      this.pinEl.hidden = true;
      this.openExternalLink.hidden = true;
      this.hintEl.hidden = false;
    }
  }

  #bindInteractions() {
    const isOverlayTarget = target =>
      Boolean(
        target.closest('.address-map__zoom') ||
          target.closest('.address-map__layer-btn') ||
          target.closest('.address-map__ext-link')
      );

    this.listen(this.root, 'pointerdown', event => {
      if (event.button !== 0 || isOverlayTarget(event.target)) return;
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (this.activePointers.size === 2) {
        this.#clearSingleClickTimer();
        this.dragState = null;
        const pts = Array.from(this.activePointers.values());
        this.pinchState = {
          startDistance: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
          startZoom: this.zoom,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
        };
        return;
      }

      const worldPixels = TILE_SIZE * 2 ** this.zoom;
      this.dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startCenterX: this.#lngToX(this.centerLng, worldPixels),
        startCenterY: this.#latToY(this.centerLat, worldPixels),
        dragged: false,
      };
      this.root.setPointerCapture(event.pointerId);
    });

    this.listen(this.root, 'pointermove', event => {
      if (this.activePointers.has(event.pointerId)) {
        this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }

      if (this.pinchState && this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (dist > 0) {
          const zoomDelta = Math.round(Math.log2(dist / this.pinchState.startDistance));
          const targetZoom = Math.max(
            MIN_ZOOM,
            Math.min(MAX_ZOOM, this.pinchState.startZoom + zoomDelta)
          );
          if (targetZoom !== this.zoom) {
            this.#zoomAtClientPoint(targetZoom - this.zoom, this.pinchState.midX, this.pinchState.midY);
          }
        }
        return;
      }

      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.startX;
      const dy = event.clientY - this.dragState.startY;
      if (!this.dragState.dragged && Math.hypot(dx, dy) < 5) return;

      this.#clearSingleClickTimer();
      this.dragState.dragged = true;
      this.root.classList.add('address-map__canvas--dragging');

      const worldPixels = TILE_SIZE * 2 ** this.zoom;
      const nextX = this.dragState.startCenterX - dx;
      const nextY = Math.max(0, Math.min(worldPixels, this.dragState.startCenterY - dy));
      this.centerLng = this.#wrapLng(this.#xToLng(nextX, worldPixels));
      this.centerLat = this.#clampLat(this.#yToLat(nextY, worldPixels));
      this.render();
    });

    const releasePointer = event => {
      this.activePointers.delete(event.pointerId);
      if (this.activePointers.size < 2) {
        this.pinchState = null;
      }

      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const wasDragged = this.dragState.dragged;
      this.dragState = null;
      this.root.classList.remove('address-map__canvas--dragging');

      if (!wasDragged && event.type === 'pointerup') {
        const clickX = event.clientX;
        const clickY = event.clientY;
        this.#clearSingleClickTimer();
        this.singleClickTimer = window.setTimeout(() => {
          this.singleClickTimer = null;
          this.#pickAtClientPoint(clickX, clickY);
        }, 200);
      }
    };

    this.listen(this.root, 'pointerup', releasePointer);
    this.listen(this.root, 'pointercancel', releasePointer);

    this.listen(this.root, 'dblclick', event => {
      if (isOverlayTarget(event.target)) return;
      event.preventDefault();
      this.#clearSingleClickTimer();
      this.#zoomAtClientPoint(1, event.clientX, event.clientY);
    });

    this.listen(
      this.root,
      'wheel',
      event => {
        if (isOverlayTarget(event.target)) return;
        event.preventDefault();
        const delta = event.deltaY < 0 ? 1 : -1;
        this.#zoomAtClientPoint(delta, event.clientX, event.clientY);
      },
      { passive: false }
    );

    this.listen(this.root, 'keydown', event => {
      const panStep = 64;
      const worldPixels = TILE_SIZE * 2 ** this.zoom;
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        this.#changeZoom(1);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        this.#changeZoom(-1);
      } else if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown'
      ) {
        event.preventDefault();
        const dx = event.key === 'ArrowLeft' ? -panStep : event.key === 'ArrowRight' ? panStep : 0;
        const dy = event.key === 'ArrowUp' ? -panStep : event.key === 'ArrowDown' ? panStep : 0;
        const nextX = this.#lngToX(this.centerLng, worldPixels) + dx;
        const nextY = Math.max(0, Math.min(worldPixels, this.#latToY(this.centerLat, worldPixels) + dy));
        this.centerLng = this.#wrapLng(this.#xToLng(nextX, worldPixels));
        this.centerLat = this.#clampLat(this.#yToLat(nextY, worldPixels));
        this.render();
      }
    });
  }

  #clearSingleClickTimer() {
    if (this.singleClickTimer !== null) {
      window.clearTimeout(this.singleClickTimer);
      this.singleClickTimer = null;
    }
  }

  #clientPointToLatLng(clientX, clientY) {
    const rect = this.root.getBoundingClientRect();
    const width = rect.width || this.root.clientWidth || 440;
    const height = rect.height || this.root.clientHeight || 240;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const worldPixels = TILE_SIZE * 2 ** this.zoom;
    const centerX = this.#lngToX(this.centerLng, worldPixels);
    const centerY = this.#latToY(this.centerLat, worldPixels);
    const targetX = centerX - width / 2 + localX;
    const targetY = Math.max(0, Math.min(worldPixels, centerY - height / 2 + localY));

    return {
      localX,
      localY,
      width,
      height,
      lat: Number(this.#clampLat(this.#yToLat(targetY, worldPixels)).toFixed(6)),
      lng: Number(this.#wrapLng(this.#xToLng(targetX, worldPixels)).toFixed(6)),
    };
  }

  #pickAtClientPoint(clientX, clientY) {
    const { lat, lng } = this.#clientPointToLatLng(clientX, clientY);
    this.pinCoords = { lat, lng };
    this.render();

    if (this.onPickLocation) {
      this.onPickLocation({ lat, lng });
    }
  }

  #zoomAtClientPoint(delta, clientX, clientY) {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom + delta));
    if (nextZoom === this.zoom) return;

    const anchor = this.#clientPointToLatLng(clientX, clientY);
    this.zoom = nextZoom;

    const newWorldPixels = TILE_SIZE * 2 ** this.zoom;
    const anchorX = this.#lngToX(anchor.lng, newWorldPixels);
    const anchorY = this.#latToY(anchor.lat, newWorldPixels);
    const nextCenterX = anchorX - (anchor.localX - anchor.width / 2);
    const nextCenterY = Math.max(
      0,
      Math.min(newWorldPixels, anchorY - (anchor.localY - anchor.height / 2))
    );

    this.centerLng = this.#wrapLng(this.#xToLng(nextCenterX, newWorldPixels));
    this.centerLat = this.#clampLat(this.#yToLat(nextCenterY, newWorldPixels));
    this.render();
  }

  #changeZoom(delta) {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom + delta));
    if (nextZoom === this.zoom) return;
    this.zoom = nextZoom;
    this.render();
  }

  #createControls() {
    const children = [];

    if (typeof this.onLocateRequest === 'function') {
      const gpsSvgNS = 'http://www.w3.org/2000/svg';
      const gpsSvg = document.createElementNS(gpsSvgNS, 'svg');
      gpsSvg.setAttribute('viewBox', '0 0 24 24');
      gpsSvg.setAttribute('width', '16');
      gpsSvg.setAttribute('height', '16');
      gpsSvg.setAttribute('fill', 'none');
      gpsSvg.setAttribute('stroke', 'currentColor');
      gpsSvg.setAttribute('stroke-width', '2');
      gpsSvg.setAttribute('stroke-linecap', 'round');
      gpsSvg.setAttribute('stroke-linejoin', 'round');
      gpsSvg.setAttribute('aria-hidden', 'true');
      const outer = document.createElementNS(gpsSvgNS, 'circle');
      outer.setAttribute('cx', '12');
      outer.setAttribute('cy', '12');
      outer.setAttribute('r', '4');
      const lines = document.createElementNS(gpsSvgNS, 'path');
      lines.setAttribute('d', 'M12 2v3m0 14v3M2 12h3m14 0h3');
      gpsSvg.append(outer, lines);

      const locateBtn = createElement(
        'button',
        {
          className: 'address-map__zoom-btn address-map__zoom-btn--gps',
          attrs: {
            type: 'button',
            'aria-label': 'Vị trí của tôi',
            title: 'Vị trí của tôi',
          },
          dataset: { mapLocateBtn: '' },
        },
        [gpsSvg]
      );
      locateBtn.addEventListener('click', () => this.onLocateRequest());
      children.push(locateBtn);
    }

    const zoomInBtn = createElement('button', {
      className: 'address-map__zoom-btn',
      text: '+',
      attrs: { type: 'button', 'aria-label': 'Phóng to bản đồ', title: 'Phóng to' },
    });
    const zoomOutBtn = createElement('button', {
      className: 'address-map__zoom-btn',
      text: '−',
      attrs: { type: 'button', 'aria-label': 'Thu nhỏ bản đồ', title: 'Thu nhỏ' },
    });

    zoomInBtn.addEventListener('click', () => this.#changeZoom(1));
    zoomOutBtn.addEventListener('click', () => this.#changeZoom(-1));
    children.push(zoomInBtn, zoomOutBtn);

    return createElement('div', { className: 'address-map__zoom' }, children);
  }

  #createLayerToggle() {
    const btn = createElement('button', {
      className: 'address-map__layer-btn',
      text: 'Vệ tinh',
      attrs: {
        type: 'button',
        'aria-label': 'Chuyển lớp bản đồ vệ tinh',
        'aria-pressed': 'false',
      },
      dataset: { mapLayerToggle: '' },
    });

    btn.addEventListener('click', () => {
      const isHybrid = this.layerType === MAP_LAYERS.ROADMAP;
      this.layerType = isHybrid ? MAP_LAYERS.HYBRID : MAP_LAYERS.ROADMAP;
      btn.textContent = isHybrid ? 'Bản đồ' : 'Vệ tinh';
      btn.setAttribute('aria-pressed', String(isHybrid));
      this.render();
    });

    return btn;
  }

  #createOpenExternalLink() {
    return createElement('a', {
      className: 'address-map__ext-link',
      text: 'Mở Google Maps ↗',
      attrs: {
        href: 'https://www.google.com/maps',
        target: '_blank',
        rel: 'noopener noreferrer',
        hidden: true,
      },
      dataset: { mapOpenExternal: '' },
    });
  }

  #createPinElement() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 32');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '36');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute(
      'd',
      'M12 1C5.9 1 1 5.9 1 12c0 7.7 11 19 11 19s11-11.3 11-19C23 5.9 18.1 1 12 1Z'
    );
    path.setAttribute('fill', '#EA4335');
    path.setAttribute('stroke', '#ffffff');
    path.setAttribute('stroke-width', '2');

    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', '12');
    dot.setAttribute('cy', '12');
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#96140C');

    svg.append(path, dot);
    return createElement('div', { className: 'address-map__pin', attrs: { hidden: true } }, [svg]);
  }

  #lngToX(lng, worldPixels) {
    return ((lng + 180) / 360) * worldPixels;
  }

  #latToY(lat, worldPixels) {
    const rad = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * worldPixels;
  }

  #xToLng(x, worldPixels) {
    return (x / worldPixels) * 360 - 180;
  }

  #yToLat(y, worldPixels) {
    const n = Math.PI - (2 * Math.PI * y) / worldPixels;
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }

  #clampLat(lat) {
    return Math.max(-85, Math.min(85, lat));
  }

  #wrapLng(lng) {
    return ((((lng + 180) % 360) + 360) % 360) - 180;
  }
}
