import { BaseComponent } from '../../core/BaseComponent.js';
import { createElement } from '../../utils/dom.js';

const TILE_SIZE = 256;
const MIN_ZOOM = 5;
const MAX_ZOOM = 18;
const DEFAULT_CENTER = Object.freeze({ lat: 10.776889, lng: 106.700806, zoom: 14 });

/**
 * InteractiveMapController — Bản đồ tương tác (Web Mercator + OpenStreetMap tiles).
 * Cho phép kéo di chuyển, phóng to/thu nhỏ và bấm vào bất kỳ vị trí nào trên bản đồ để lấy tọa độ.
 */
export class InteractiveMapController extends BaseComponent {
  /**
   * @param {HTMLElement} container
   * @param {object} [options]
   * @param {(coords: { lat: number, lng: number }) => void} [options.onPickLocation]
   */
  constructor(container, { onPickLocation } = {}) {
    super(container);
    this.onPickLocation = onPickLocation;

    this.centerLat = DEFAULT_CENTER.lat;
    this.centerLng = DEFAULT_CENTER.lng;
    this.zoom = DEFAULT_CENTER.zoom;
    /** @type {{ lat: number, lng: number } | null} */
    this.pinCoords = null;
    /** @type {Map<string, HTMLImageElement>} */
    this.tileCache = new Map();
    this.dragState = null;

    this.tilesLayer = createElement('div', { className: 'address-map__tiles' });
    this.pinEl = this.#createPinElement();
    this.zoomControls = this.#createZoomControls();
    this.hintEl = createElement('span', {
      className: 'address-map__hint',
      text: 'Bấm lên bản đồ để chọn vị trí',
    });
    this.attribEl = createElement('span', {
      className: 'address-map__attrib',
      text: '© OpenStreetMap',
    });

    this.root.replaceChildren(
      this.tilesLayer,
      this.pinEl,
      this.zoomControls,
      this.hintEl,
      this.attribEl
    );

    this.#bindInteractions();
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
    this.centerLat = DEFAULT_CENTER.lat;
    this.centerLng = DEFAULT_CENTER.lng;
    this.zoom = DEFAULT_CENTER.zoom;
    this.pinCoords = null;
    this.render();
  }

  /**
   * Vẽ lại các ô bản đồ và vị trí ghim theo kích thước khung hiện tại.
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
        const key = `${this.zoom}/${wrappedX}/${ty}/${tx}`;
        activeKeys.add(key);

        let img = this.tileCache.get(key);
        if (!img) {
          img = createElement('img', {
            className: 'address-map__tile',
            attrs: {
              src: `https://tile.openstreetmap.org/${this.zoom}/${wrappedX}/${ty}.png`,
              alt: '',
              draggable: 'false',
              decoding: 'async',
            },
          });
          this.tileCache.set(key, img);
        }

        img.style.left = `${Math.round(tx * TILE_SIZE - viewLeft)}px`;
        img.style.top = `${Math.round(ty * TILE_SIZE - viewTop)}px`;
        fragment.append(img);
      }
    }

    // Dọn bớt cache để tránh giữ quá nhiều tile cũ
    if (this.tileCache.size > 80) {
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
    } else {
      this.pinEl.hidden = true;
    }
  }

  #bindInteractions() {
    this.listen(this.root, 'pointerdown', event => {
      if (event.button !== 0 || event.target.closest('.address-map__zoom')) return;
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
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.startX;
      const dy = event.clientY - this.dragState.startY;
      if (!this.dragState.dragged && Math.hypot(dx, dy) < 5) return;

      this.dragState.dragged = true;
      this.root.classList.add('address-map__canvas--dragging');

      const worldPixels = TILE_SIZE * 2 ** this.zoom;
      const nextX = this.dragState.startCenterX - dx;
      const nextY = Math.max(0, Math.min(worldPixels, this.dragState.startCenterY - dy));
      this.centerLng = this.#wrapLng(this.#xToLng(nextX, worldPixels));
      this.centerLat = this.#clampLat(this.#yToLat(nextY, worldPixels));
      this.render();
    });

    const finishPointer = event => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const wasDragged = this.dragState.dragged;
      this.dragState = null;
      this.root.classList.remove('address-map__canvas--dragging');

      if (!wasDragged) {
        this.#pickAtClientPoint(event.clientX, event.clientY);
      }
    };

    this.listen(this.root, 'pointerup', finishPointer);
    this.listen(this.root, 'pointercancel', () => {
      this.dragState = null;
      this.root.classList.remove('address-map__canvas--dragging');
    });

    this.listen(
      this.root,
      'wheel',
      event => {
        event.preventDefault();
        const delta = event.deltaY < 0 ? 1 : -1;
        this.#changeZoom(delta);
      },
      { passive: false }
    );
  }

  #pickAtClientPoint(clientX, clientY) {
    const rect = this.root.getBoundingClientRect();
    const width = rect.width || this.root.clientWidth || 440;
    const height = rect.height || this.root.clientHeight || 240;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const worldPixels = TILE_SIZE * 2 ** this.zoom;
    const centerX = this.#lngToX(this.centerLng, worldPixels);
    const centerY = this.#latToY(this.centerLat, worldPixels);
    const clickedX = centerX - width / 2 + localX;
    const clickedY = Math.max(0, Math.min(worldPixels, centerY - height / 2 + localY));

    const lat = Number(this.#clampLat(this.#yToLat(clickedY, worldPixels)).toFixed(6));
    const lng = Number(this.#wrapLng(this.#xToLng(clickedX, worldPixels)).toFixed(6));
    this.pinCoords = { lat, lng };
    this.render();

    if (this.onPickLocation) {
      this.onPickLocation({ lat, lng });
    }
  }

  #changeZoom(delta) {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom + delta));
    if (nextZoom === this.zoom) return;
    this.zoom = nextZoom;
    this.render();
  }

  #createZoomControls() {
    const zoomInBtn = createElement('button', {
      className: 'address-map__zoom-btn',
      text: '+',
      attrs: { type: 'button', 'aria-label': 'Phóng to bản đồ' },
    });
    const zoomOutBtn = createElement('button', {
      className: 'address-map__zoom-btn',
      text: '−',
      attrs: { type: 'button', 'aria-label': 'Thu nhỏ bản đồ' },
    });

    zoomInBtn.addEventListener('click', () => this.#changeZoom(1));
    zoomOutBtn.addEventListener('click', () => this.#changeZoom(-1));

    return createElement('div', { className: 'address-map__zoom' }, [zoomInBtn, zoomOutBtn]);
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
    path.setAttribute('fill', '#952c40');
    path.setAttribute('stroke', '#ffffff');
    path.setAttribute('stroke-width', '2');

    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', '12');
    dot.setAttribute('cy', '12');
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#ffffff');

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
