/**
 * Kiểm tra tệp ảnh hợp lệ (ưu tiên .webp và các định dạng ảnh phổ biến).
 * @param {File} file
 */
export function isSupportedImageFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(webp|png|jpe?g|gif|bmp)$/i.test(file.name || '');
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể giải mã tệp ảnh.'));
    img.src = src;
  });
}

/**
 * Đọc tệp ảnh tải lên, thu gọn kích thước và chuyển sang định dạng WebP (data:image/webp) để lưu gọn nhẹ.
 * @param {File} file
 * @param {object} [options]
 * @param {number} [options.maxSize=480]
 * @param {number} [options.quality=0.86]
 * @returns {Promise<string>}
 */
export async function convertImageFileToWebp(file, { maxSize = 480, quality = 0.86 } = {}) {
  if (!isSupportedImageFile(file)) {
    throw new Error('Vui lòng chọn tệp ảnh (.webp, .png hoặc .jpg).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || maxSize) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || maxSize) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  ctx.drawImage(img, 0, 0, width, height);
  const webpDataUrl = canvas.toDataURL('image/webp', quality);
  if (webpDataUrl.startsWith('data:image/webp')) {
    return webpDataUrl;
  }

  if (file.type === 'image/webp' || /\.webp$/i.test(file.name || '')) {
    return rawDataUrl;
  }

  return webpDataUrl;
}
