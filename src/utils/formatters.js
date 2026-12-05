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
  return vndFormatter.format(amount);
}

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu để tìm kiếm linh hoạt
 * (VD: "Hồng Ngọc" -> "hong ngoc", "Đào Xuân" -> "dao xuan").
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
 * Định dạng thời gian đặt hàng theo chuẩn vi-VN.
 * @param {number} timestamp
 * @returns {string}
 */
export function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString('vi-VN');
}
