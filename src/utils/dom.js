/**
 * Tạo phần tử DOM an toàn, tránh lỗ hổng XSS từ việc nối chuỗi innerHTML.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {object} [options]
 * @param {string} [options.className]
 * @param {string} [options.text]
 * @param {Record<string, string | number | boolean>} [options.attrs]
 * @param {Record<string, string>} [options.dataset]
 * @param {Array<Node | string | null | undefined>} [children]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function createElement(tag, options = {}, children = []) {
  const el = document.createElement(tag);
  if (options.className) {
    el.className = options.className;
  }
  if (options.text !== undefined) {
    el.textContent = options.text;
  }
  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      if (value === false || value === null || value === undefined) continue;
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  if (options.dataset) {
    for (const [key, value] of Object.entries(options.dataset)) {
      el.dataset[key] = value;
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/**
 * Bổ sung thao tác kéo chuột ngang (click-and-drag) cho dải chip lọc trên máy tính,
 * vẫn giữ nguyên cuộn chạm tự nhiên trên điện thoại và bàn di chuột.
 * @param {HTMLElement} strip
 * @param {string} [draggingClass='filter-bar__chips--dragging']
 * @returns {() => void} Hàm hủy sự kiện
 */
export function enableDragScroll(strip, draggingClass = 'filter-bar__chips--dragging') {
  let dragState = null;
  let moved = false;

  const onPointerDown = event => {
    moved = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if (strip.scrollWidth <= strip.clientWidth) return;
    dragState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: strip.scrollLeft,
    };
    strip.setPointerCapture(event.pointerId);
  };

  const onPointerMove = event => {
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - dragState.startX;
    if (!moved && Math.abs(deltaX) < 5) return;
    moved = true;
    strip.classList.add(draggingClass);
    strip.scrollLeft = dragState.startScrollLeft - deltaX;
  };

  const onPointerEnd = () => {
    dragState = null;
    strip.classList.remove(draggingClass);
  };

  const onClickCapture = event => {
    if (moved && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
    moved = false;
  };

  strip.addEventListener('pointerdown', onPointerDown);
  strip.addEventListener('pointermove', onPointerMove);
  strip.addEventListener('lostpointercapture', onPointerEnd);
  strip.addEventListener('pointerup', onPointerEnd);
  strip.addEventListener('click', onClickCapture, true);

  return () => {
    strip.removeEventListener('pointerdown', onPointerDown);
    strip.removeEventListener('pointermove', onPointerMove);
    strip.removeEventListener('lostpointercapture', onPointerEnd);
    strip.removeEventListener('pointerup', onPointerEnd);
    strip.removeEventListener('click', onClickCapture, true);
  };
}
