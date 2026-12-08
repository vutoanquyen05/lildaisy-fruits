const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
});

/**
 * Định dạng số tiền sang chuẩn tiền tệ Việt Nam (VD: 950.000 ₫).
 * @param {number} amount
 * @returns {string}
 */
export function formatCurrency(amount) {
  return vndFormatter.format(Number(amount) || 0);
}

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu để tìm kiếm linh hoạt.
 * @param {string} text
 * @returns {string}
 */
export function normalizeSearchText(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

/**
 * Định dạng ngày giờ gọn gàng theo chuẩn vi-VN.
 * @param {number} timestamp
 * @returns {string}
 */
export function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
