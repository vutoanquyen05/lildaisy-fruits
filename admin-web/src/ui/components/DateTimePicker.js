import { createElement } from '../../utils/dom.js';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function pad2(num) {
  return String(num).padStart(2, '0');
}

function clampNumber(value, min, max, fallback) {
  const num = Number.parseInt(String(value || ''), 10);
  if (Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

/**
 * Tạo ô combo box cho phép vừa gõ số trực tiếp vừa bấm mũi tên chọn từ danh sách.
 * @param {object} params
 * @param {number} params.min
 * @param {number} params.max
 * @param {string} params.ariaLabel
 * @param {Record<string, string>} params.dataset
 */
function createTimeCombobox({ min, max, ariaLabel, dataset }) {
  let currentValue = min;

  const input = createElement('input', {
    className: 'time-combobox__input',
    attrs: {
      type: 'text',
      inputmode: 'numeric',
      maxlength: '2',
      role: 'combobox',
      'aria-expanded': 'false',
      'aria-haspopup': 'listbox',
      'aria-label': ariaLabel,
    },
    dataset,
  });

  const toggleBtn = createElement('button', {
    className: 'time-combobox__toggle',
    text: '▾',
    attrs: { type: 'button', 'aria-label': `Mở danh sách ${ariaLabel.toLowerCase()}` },
  });

  const menu = createElement('div', {
    className: 'time-combobox__menu',
    attrs: { role: 'listbox', hidden: true },
  });

  const options = [];
  for (let val = min; val <= max; val++) {
    const label = pad2(val);
    const optBtn = createElement('button', {
      className: 'time-combobox__option',
      text: label,
      attrs: { type: 'button', role: 'option' },
      dataset: { value: String(val) },
    });
    optBtn.addEventListener('click', () => {
      setValue(val);
      setOpen(false);
      input.focus();
    });
    options.push(optBtn);
  }
  menu.replaceChildren(...options);

  const setOpen = open => {
    menu.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (open) {
      const activeOpt = options.find(opt => Number(opt.dataset.value) === currentValue);
      if (activeOpt) activeOpt.scrollIntoView({ block: 'nearest' });
    }
  };

  const setValue = val => {
    currentValue = clampNumber(val, min, max, min);
    input.value = pad2(currentValue);
    for (const opt of options) {
      const isSelected = Number(opt.dataset.value) === currentValue;
      opt.classList.toggle('time-combobox__option--active', isSelected);
      opt.setAttribute('aria-selected', String(isSelected));
    }
  };

  const commit = () => {
    setValue(clampNumber(input.value, min, max, currentValue));
    return currentValue;
  };

  input.addEventListener('input', () => {
    input.value = input.value.replace(/[^0-9]/g, '').slice(0, 2);
  });

  input.addEventListener('blur', () => {
    commit();
  });

  toggleBtn.addEventListener('click', () => {
    setOpen(menu.hidden);
  });

  const root = createElement('div', { className: 'time-combobox' }, [
    createElement('div', { className: 'time-combobox__control' }, [input, toggleBtn]),
    menu,
  ]);

  return {
    root,
    menu,
    setValue,
    commit,
    close: () => setOpen(false),
    contains: target => root.contains(target),
  };
}

/**
 * Khung lịch chung dùng lại cho cả bộ chọn ngày+giờ và bộ lọc ngày doanh thu.
 * @param {object} params
 * @param {() => void} [params.onDayClick]
 */
function createCalendarView({ onDayClick } = {}) {
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();
  let selectedYear = now.getFullYear();
  let selectedMonth = now.getMonth();
  let selectedDay = now.getDate();

  const prevBtn = createElement('button', {
    className: 'datetime-picker__nav-btn',
    text: '‹',
    attrs: { type: 'button', 'aria-label': 'Tháng trước' },
    dataset: { pickerPrev: '' },
  });

  const nextBtn = createElement('button', {
    className: 'datetime-picker__nav-btn',
    text: '›',
    attrs: { type: 'button', 'aria-label': 'Tháng sau' },
    dataset: { pickerNext: '' },
  });

  const monthSelect = createElement(
    'select',
    {
      className: 'datetime-picker__select',
      attrs: { 'aria-label': 'Chọn tháng' },
      dataset: { pickerMonth: '' },
    },
    Array.from({ length: 12 }, (_, idx) =>
      createElement('option', {
        text: `Tháng ${idx + 1}`,
        attrs: { value: String(idx) },
      })
    )
  );

  const baseYear = now.getFullYear();
  const yearSelect = createElement(
    'select',
    {
      className: 'datetime-picker__select',
      attrs: { 'aria-label': 'Chọn năm' },
      dataset: { pickerYear: '' },
    },
    Array.from({ length: 6 }, (_, i) => baseYear - 2 + i).map(y =>
      createElement('option', { text: String(y), attrs: { value: String(y) } })
    )
  );

  const weekdayRow = createElement(
    'div',
    { className: 'datetime-picker__weekdays' },
    WEEKDAYS.map(label => createElement('span', { className: 'datetime-picker__weekday', text: label }))
  );

  const daysGrid = createElement('div', {
    className: 'datetime-picker__days',
    dataset: { pickerDays: '' },
  });

  const headerEl = createElement('div', { className: 'datetime-picker__head' }, [
    prevBtn,
    createElement('div', { className: 'datetime-picker__selectors' }, [monthSelect, yearSelect]),
    nextBtn,
  ]);

  const ensureYearOption = year => {
    const str = String(year);
    const hasOption = Array.from(yearSelect.options).some(opt => opt.value === str);
    if (!hasOption) {
      yearSelect.append(createElement('option', { text: str, attrs: { value: str } }));
    }
  };

  const renderCalendar = () => {
    ensureYearOption(viewYear);
    monthSelect.value = String(viewMonth);
    yearSelect.value = String(viewYear);

    const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDay = now.getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(createElement('span', { className: 'datetime-picker__spacer' }));
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const isSelected =
        day === selectedDay && viewMonth === selectedMonth && viewYear === selectedYear;
      const isToday = day === todayDay && viewMonth === todayMonth && viewYear === todayYear;
      const dayBtn = createElement('button', {
        className: `datetime-picker__day${isSelected ? ' datetime-picker__day--selected' : ''}${isToday ? ' datetime-picker__day--today' : ''}`,
        text: String(day),
        attrs: { type: 'button', 'aria-pressed': String(isSelected) },
        dataset: { pickerDay: String(day) },
      });
      dayBtn.addEventListener('click', () => {
        selectedYear = viewYear;
        selectedMonth = viewMonth;
        selectedDay = day;
        renderCalendar();
        if (onDayClick) onDayClick({ day, month: selectedMonth + 1, year: selectedYear });
      });
      cells.push(dayBtn);
    }

    daysGrid.replaceChildren(...cells);
  };

  prevBtn.addEventListener('click', () => {
    if (viewMonth === 0) {
      viewMonth = 11;
      viewYear -= 1;
    } else {
      viewMonth -= 1;
    }
    renderCalendar();
  });

  nextBtn.addEventListener('click', () => {
    if (viewMonth === 11) {
      viewMonth = 0;
      viewYear += 1;
    } else {
      viewMonth += 1;
    }
    renderCalendar();
  });

  monthSelect.addEventListener('change', () => {
    viewMonth = Number(monthSelect.value);
    renderCalendar();
  });

  yearSelect.addEventListener('change', () => {
    viewYear = Number(yearSelect.value);
    renderCalendar();
  });

  return {
    elements: [headerEl, weekdayRow, daysGrid],
    renderCalendar,
    getViewPeriod: () => ({ month: viewMonth + 1, year: viewYear }),
    getSelectedDate: () => ({ day: selectedDay, month: selectedMonth + 1, year: selectedYear }),
    setSelectedDate: ({ year, month, day }) => {
      selectedYear = year;
      selectedMonth = month - 1;
      selectedDay = day;
      viewYear = year;
      viewMonth = month - 1;
    },
    setViewPeriod: ({ year, month }) => {
      if (year) viewYear = year;
      if (month) viewMonth = month - 1;
    },
  };
}

/**
 * Bộ chọn ngày/tháng/năm và giờ/phút dạng combo box cho phép điền trực tiếp.
 * @param {object} params
 * @param {HTMLInputElement} params.inputElement
 * @returns {{ element: HTMLElement, toggle: () => void, close: () => void }}
 */
export function createDateTimePicker({ inputElement }) {
  const now = new Date();
  let hour = now.getHours() || 24;
  let minute = now.getMinutes();

  const calendar = createCalendarView();

  const parseInputValue = () => {
    const match = inputElement.value
      .trim()
      .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*[·\-]\s*(\d{1,2}):(\d{2})$/);
    if (!match) return;
    const d = Number(match[1]);
    const m = Number(match[2]);
    const y = Number(match[3]);
    const h = Number(match[4]);
    const min = Number(match[5]);
    const probe = new Date(y, m - 1, d);
    if (probe.getFullYear() === y && probe.getMonth() === m - 1 && probe.getDate() === d) {
      calendar.setSelectedDate({ year: y, month: m, day: d });
    }
    if (h >= 1 && h <= 24) hour = h;
    if (min >= 0 && min <= 59) minute = min;
  };

  const hourCombobox = createTimeCombobox({
    min: 1,
    max: 24,
    ariaLabel: 'Giờ',
    dataset: { pickerHour: '' },
  });

  const minuteCombobox = createTimeCombobox({
    min: 0,
    max: 59,
    ariaLabel: 'Phút',
    dataset: { pickerMinute: '' },
  });

  const closeBtn = createElement('button', {
    className: 'button button--secondary button--compact',
    text: 'Đóng',
    attrs: { type: 'button' },
  });

  const applyBtn = createElement('button', {
    className: 'button button--compact',
    text: 'Chọn',
    attrs: { type: 'button' },
    dataset: { pickerApply: '' },
  });

  const pickerEl = createElement(
    'div',
    { className: 'datetime-picker', attrs: { hidden: true }, dataset: { datetimePicker: '' } },
    [
      ...calendar.elements,
      createElement('div', { className: 'datetime-picker__time' }, [
        createElement('span', { className: 'datetime-picker__time-label', text: 'Giờ giao:' }),
        createElement('div', { className: 'datetime-picker__time-inputs' }, [
          hourCombobox.root,
          createElement('span', { text: ':' }),
          minuteCombobox.root,
        ]),
      ]),
      createElement('div', { className: 'datetime-picker__actions' }, [closeBtn, applyBtn]),
    ]
  );

  pickerEl.addEventListener('click', event => {
    const target = /** @type {Node} */ (event.target);
    if (!hourCombobox.contains(target)) hourCombobox.close();
    if (!minuteCombobox.contains(target)) minuteCombobox.close();
  });

  closeBtn.addEventListener('click', () => {
    hourCombobox.close();
    minuteCombobox.close();
    pickerEl.hidden = true;
  });

  applyBtn.addEventListener('click', () => {
    hour = hourCombobox.commit();
    minute = minuteCombobox.commit();
    hourCombobox.close();
    minuteCombobox.close();
    const { day, month, year } = calendar.getSelectedDate();
    const formatted = `${pad2(day)}/${pad2(month)}/${year} · ${pad2(hour)}:${pad2(minute)}`;
    inputElement.value = formatted;
    pickerEl.hidden = true;
    inputElement.focus();
  });

  return {
    element: pickerEl,
    toggle: () => {
      if (pickerEl.hidden) {
        parseInputValue();
        calendar.renderCalendar();
        hourCombobox.setValue(hour);
        minuteCombobox.setValue(minute);
        pickerEl.hidden = false;
      } else {
        hourCombobox.close();
        minuteCombobox.close();
        pickerEl.hidden = true;
      }
    },
    close: () => {
      hourCombobox.close();
      minuteCombobox.close();
      pickerEl.hidden = true;
    },
  };
}

/**
 * Bộ chọn lịch nổi dùng cho lọc doanh thu (chọn ngày trực tiếp hoặc chọn cả tháng / năm đang xem).
 * @param {object} params
 * @param {(period: { day: string, month: string, year: string }) => void} params.onSelect
 */
export function createDateFilterPicker({ onSelect }) {
  const calendar = createCalendarView({
    onDayClick: ({ day, month, year }) => {
      onSelect({ day: pad2(day), month: pad2(month), year: String(year) });
      pickerEl.hidden = true;
    },
  });

  const pickMonthBtn = createElement('button', {
    className: 'button button--secondary button--compact',
    text: 'Cả tháng',
    attrs: { type: 'button' },
    dataset: { revenuePickMonth: '' },
  });

  const pickYearBtn = createElement('button', {
    className: 'button button--secondary button--compact',
    text: 'Cả năm',
    attrs: { type: 'button' },
    dataset: { revenuePickYear: '' },
  });

  const closeBtn = createElement('button', {
    className: 'button button--secondary button--compact',
    text: 'Đóng',
    attrs: { type: 'button' },
  });

  const pickerEl = createElement(
    'div',
    {
      className: 'datetime-picker revenue-combobox__calendar',
      attrs: { hidden: true },
      dataset: { revenueCalendar: '' },
    },
    [
      ...calendar.elements,
      createElement('div', { className: 'datetime-picker__actions' }, [
        pickMonthBtn,
        pickYearBtn,
        closeBtn,
      ]),
    ]
  );

  pickMonthBtn.addEventListener('click', () => {
    const { month, year } = calendar.getViewPeriod();
    onSelect({ day: '', month: pad2(month), year: String(year) });
    pickerEl.hidden = true;
  });

  pickYearBtn.addEventListener('click', () => {
    const { year } = calendar.getViewPeriod();
    onSelect({ day: '', month: '', year: String(year) });
    pickerEl.hidden = true;
  });

  closeBtn.addEventListener('click', () => {
    pickerEl.hidden = true;
  });

  return {
    element: pickerEl,
    toggle: ({ day, month, year } = {}) => {
      if (!pickerEl.hidden) {
        pickerEl.hidden = true;
        return;
      }
      const d = Number(day);
      const m = Number(month);
      const y = Number(year);
      if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        calendar.setSelectedDate({ year: y, month: m, day: d });
      } else if (y >= 1900 || (m >= 1 && m <= 12)) {
        const now = new Date();
        calendar.setViewPeriod({
          year: y >= 1900 ? y : now.getFullYear(),
          month: m >= 1 && m <= 12 ? m : now.getMonth() + 1,
        });
      }
      calendar.renderCalendar();
      pickerEl.hidden = false;
    },
    close: () => {
      pickerEl.hidden = true;
    },
  };
}
