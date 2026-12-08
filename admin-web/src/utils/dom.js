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
 * Dựng một dải chip lọc dùng chung cho các panel.
 * @param {HTMLElement} container
 * @param {Array<{ value: string, label: string }>} options
 * @param {string} activeValue
 */
export function renderFilterChips(container, options, activeValue) {
  const buttons = options.map(opt =>
    createElement('button', {
      className: `chip${opt.value === activeValue ? ' chip--active' : ''}`,
      text: opt.label,
      attrs: {
        type: 'button',
        'aria-pressed': String(opt.value === activeValue),
      },
      dataset: { filterValue: opt.value },
    })
  );
  container.replaceChildren(...buttons);
}
