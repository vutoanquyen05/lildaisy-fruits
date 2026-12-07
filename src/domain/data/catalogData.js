import { GiftBasketProduct, GiftBoxProduct, ImportedFruitProduct } from '../models/Product.js';

export const STORE_CONTACT = Object.freeze({
  brandName: 'Lil’Daisy Fruits',
  phoneDisplay: '0982.088.098',
  phoneTel: '0982088098',
  smsPhone: '+84982088098',
  email: 'lildaisyfruits@gmail.com',
  address: '12 Nguyễn Trọng Tuyển, P. Cầu Kiệu, TP.HCM',
  // Dán URL Web App từ Google Apps Script (scripts/feedback-to-sheets.gs) vào đây để tự động lưu góp ý vào Google Sheets
  feedbackSheetUrl: 'https://script.google.com/macros/s/AKfycbx5F0XtN8LP1kvhuMESC-YQAlThqYzz02Z7fx-o6cVuLhJZlyy8qs2BC-SPbeuzxFX8/exec',
});

const rawGiftBaskets = [
  { id: 1, name: 'Hồng Ngọc', occasion: 'Tri ân', price: 950000, fruit: 'Táo đỏ, nho tím, cam và lê', finish: 'Giỏ mây, nơ lụa đỏ rượu và hoa baby trắng', image: 'images/basket/basket-1.webp' },
  { id: 2, name: 'An Nhiên', occasion: 'Thăm hỏi', price: 650000, fruit: 'Nho xanh, táo xanh, kiwi vàng và lê', finish: 'Giỏ nan sáng màu, nơ xanh rêu và hoa cúc trắng', image: 'images/basket/basket-2.webp' },
  { id: 3, name: 'Nắng Hồng', occasion: 'Sinh nhật', price: 790000, fruit: 'Đào, dâu tây, mận đỏ và táo đỏ', finish: 'Giỏ mây hồng phấn cùng nơ satin đồng màu', image: 'images/basket/basket-3.webp' },
  { id: 4, name: 'Mùa Thương', occasion: 'Tri ân', price: 1050000, fruit: 'Nho tím, cam, lê vàng và xoài', finish: 'Giỏ mây nâu sẫm, giấy lót kem và nơ lụa kem', image: 'images/basket/basket-4.webp' },
  { id: 5, name: 'Ban Mai', occasion: 'Thăm hỏi', price: 720000, fruit: 'Nho đỏ, lựu đỏ, cherry và táo đỏ', finish: 'Giỏ mây nâu trầm và nơ tím mận', image: 'images/basket/basket-5.webp' },
  { id: 6, name: 'Viên Mãn', occasion: 'Sinh nhật', price: 1250000, fruit: 'Lê Hàn Quốc, cam, xoài và nho xanh', finish: 'Giỏ dây bện tự nhiên, hoa cúc trắng và nơ kem', image: 'images/basket/basket-6.webp' },
  { id: 7, name: 'Đào Xuân', occasion: 'Sinh nhật', price: 890000, fruit: 'Táo đỏ, việt quất, lê xanh và đào', finish: 'Giỏ mây sáng màu và nơ hồng đất', image: 'images/basket/basket-7.webp' },
  { id: 8, name: 'Tâm Giao', occasion: 'Tri ân', price: 990000, fruit: 'Lê xanh, táo đỏ, nho xanh và mận vàng', finish: 'Giỏ nan sáng màu và nơ xanh bạc hà', image: 'images/basket/basket-8.webp' },
  { id: 9, name: 'Nắng Mai', occasion: 'Thăm hỏi', price: 690000, fruit: 'Táo đỏ, nho tím, cam, lê và dâu tây', finish: 'Giỏ mây, hoa cúc trắng và nơ cam đất', image: 'images/basket/basket-9.webp' },
  { id: 10, name: 'Thanh An', occasion: 'Thăm hỏi', price: 1090000, fruit: 'Lựu đỏ, lê vàng, dâu tây và nho tím', finish: 'Giỏ mây nâu ấm, hoa baby trắng và nơ hồng san hô', image: 'images/basket/basket-10.webp' },
  { id: 11, name: 'Tím Mộng', occasion: 'Sinh nhật', price: 850000, fruit: 'Xoài vàng, nho xanh, cam và táo đỏ', finish: 'Giỏ đan quai hai bên, lá bạc hà và nơ kem vàng', image: 'images/basket/basket-11.webp' },
  { id: 12, name: 'Phúc Lộc', occasion: 'Tri ân', price: 1190000, fruit: 'Lựu đỏ, lê vàng, dâu tây và nho tím', finish: 'Giỏ mây nâu ấm viền hoa baby trắng và nơ hồng san hô', image: 'images/basket/basket-12.webp' },
];

const rawGiftBoxes = [
  { id: 201, name: 'Ánh Kim', occasion: 'Tri ân', price: 790000, fruit: 'Nho đen, táo Fuji, lê vàng và mận đỏ', finish: 'Hộp đỏ đô, nơ vàng champagne', image: 'images/box/box-1.webp' },
  { id: 202, name: 'Bạch Ngọc', occasion: 'Sinh nhật', price: 690000, fruit: 'Dâu tây, đào hồng, táo Gala và kiwi vàng', finish: 'Hộp trắng kem, nơ hồng pastel', image: 'images/box/box-2.webp' },
  { id: 203, name: 'Thanh Thảo', occasion: 'Thăm hỏi', price: 880000, fruit: 'Nho xanh mẫu đơn, xoài vàng, lê xanh và cam vàng', finish: 'Hộp xanh rêu nhạt, nơ kem bơ', image: 'images/box/box-3.webp' },
  { id: 204, name: 'Thịnh Vượng', occasion: 'Tri ân', price: 820000, fruit: 'Việt quất, lê Hàn Quốc, quýt vàng và táo xanh', finish: 'Hộp xanh navy, nơ vàng đồng', image: 'images/box/box-4.webp' },
  { id: 205, name: 'Tâm Tình', occasion: 'Sinh nhật', price: 760000, fruit: 'Nho đỏ, lựu đỏ, xuân đào và táo đỏ', finish: 'Hộp hồng đất, nơ đỏ rượu', image: 'images/box/box-5.webp' },
  { id: 206, name: 'Nắng Thu', occasion: 'Thăm hỏi', price: 650000, fruit: 'Nho tím, xoài vàng, cam vàng và kiwi vàng', finish: 'Hộp vàng kraft ấm, nơ nâu socola', image: 'images/box/box-6.webp' },
  { id: 207, name: 'Bình Yên', occasion: 'Thăm hỏi', price: 670000, fruit: 'Nho xanh, đào hồng, táo xanh và quýt vàng', finish: 'Hộp xanh bạc hà pastel, nơ trắng ngà', image: 'images/box/box-7.webp' },
  { id: 208, name: 'Trầm Ấm', occasion: 'Tri ân', price: 740000, fruit: 'Nho đỏ, cam vàng, táo Fuji và lê Hàn Quốc', finish: 'Hộp nâu espresso, nơ cam đất', image: 'images/box/box-8.webp' },
  { id: 209, name: 'Mộng Mơ', occasion: 'Sinh nhật', price: 680000, fruit: 'Nho tím, mận đỏ, lê xanh và táo đỏ', finish: 'Hộp tím lavender nhạt, nơ tím mận', image: 'images/box/box-9.webp' },
  { id: 210, name: 'San Hô', occasion: 'Sinh nhật', price: 720000, fruit: 'Dâu tây, lê Hàn Quốc, quýt vàng và kiwi vàng', finish: 'Hộp cam san hô nhạt, nơ xanh ô-liu', image: 'images/box/box-10.webp' },
  { id: 211, name: 'Cát Tường', occasion: 'Tri ân', price: 950000, fruit: 'Cherry đỏ, lê Hàn Quốc, lựu đỏ và cam vàng', finish: 'Hộp xanh lá đậm, nơ vàng đồng', image: 'images/box/box-11.webp' },
  { id: 212, name: 'Thanh Xuân', occasion: 'Thăm hỏi', price: 890000, fruit: 'Nho xanh mẫu đơn, xuân đào, xoài vàng và táo Gala đỏ', finish: 'Hộp xanh dương pastel, nơ hồng đất', image: 'images/box/box-12.webp' },
];

const rawImportedFruits = [
  { id: 101, name: 'Táo Gala', origin: 'New Zealand', price: 119000, flavor: 'Thịt giòn, vị ngọt dịu', image: 'images/fruit/fruit-1.webp' },
  { id: 102, name: 'Cam Navel', origin: 'Úc', price: 99000, flavor: 'Múi mọng nước, thơm nhẹ', image: 'images/fruit/fruit-2.webp' },
  { id: 103, name: 'Nho xanh không hạt', origin: 'Mỹ', price: 209000, flavor: 'Quả xanh giòn mọng, vị ngọt thanh mát', image: 'images/fruit/fruit-3.webp' },
  { id: 104, name: 'Nho đỏ không hạt', origin: 'Úc', price: 219000, flavor: 'Quả căng mọng, ngọt giòn tự nhiên', image: 'images/fruit/fruit-4.webp' },
  { id: 105, name: 'Táo xanh Pháp', origin: 'Pháp', price: 135000, flavor: 'Vỏ xanh bóng, giòn thơm dịu nhẹ', image: 'images/fruit/fruit-5.webp' },
  { id: 106, name: 'Nho đỏ Crimson', origin: 'Mỹ', price: 229000, flavor: 'Trái săn chắc, vị ngọt đậm đà', image: 'images/fruit/fruit-6.webp' },
  { id: 107, name: 'Quýt đường Úc', origin: 'Úc', price: 149000, flavor: 'Vỏ mỏng dễ bóc, vị ngọt thanh mọng nước', image: 'images/fruit/fruit-7.webp' },
  { id: 108, name: 'Đào lông', origin: 'Úc', price: 199000, flavor: 'Vỏ phủ lông mịn, hương thơm dịu', image: 'images/fruit/fruit-8.webp' },
  { id: 109, name: 'Táo Envy', origin: 'New Zealand', price: 179000, flavor: 'Ruột trắng giòn tan, ngọt thơm đặc trưng', image: 'images/fruit/fruit-9.webp' },
  { id: 110, name: 'Lê Hàn Quốc', origin: 'Hàn Quốc', price: 139000, flavor: 'Thịt trắng giòn, nhiều nước', image: 'images/fruit/fruit-10.webp' },
  { id: 111, name: 'Xoài Nam Dok Mai', origin: 'Thái Lan', price: 169000, flavor: 'Thịt vàng mịn, vị ngọt thơm ít xơ', image: 'images/fruit/fruit-11.webp' },
  { id: 112, name: 'Lựu đỏ', origin: 'Mỹ', price: 189000, flavor: 'Hạt đỏ mọng, vị ngọt thanh', image: 'images/fruit/fruit-12.webp' },
];

export const GIFT_BASKET_PRODUCTS = Object.freeze(
  rawGiftBaskets.map(item => new GiftBasketProduct(item))
);

export const GIFT_BOX_PRODUCTS = Object.freeze(
  rawGiftBoxes.map(item => new GiftBoxProduct(item))
);

export const IMPORTED_FRUIT_PRODUCTS = Object.freeze(
  rawImportedFruits.map(item => new ImportedFruitProduct(item))
);

/**
 * Cấu hình mức giá lọc mở rộng (Open/Closed Principle):
 * Muốn thêm khoảng giá mới chỉ cần bổ sung phần tử vào mảng cấu hình.
 */
export const BASKET_BUDGET_FILTERS = Object.freeze([
  { value: 'all', label: 'Tất cả mức giá', predicate: () => true },
  { value: 'under', label: 'Dưới 1 triệu', predicate: product => product.price < 1_000_000 },
  { value: 'over', label: 'Từ 1 triệu', predicate: product => product.price >= 1_000_000 },
]);

export const BOX_BUDGET_FILTERS = Object.freeze([
  { value: 'all', label: 'Tất cả mức giá', predicate: () => true },
  { value: 'under', label: 'Dưới 750.000 ₫', predicate: product => product.price < 750_000 },
  { value: 'over', label: 'Từ 750.000 ₫', predicate: product => product.price >= 750_000 },
]);

export const FRUIT_BUDGET_FILTERS = Object.freeze([
  { value: 'all', label: 'Tất cả mức giá', predicate: () => true },
  { value: 'under', label: 'Dưới 200.000 ₫', predicate: product => product.price < 200_000 },
  { value: 'over', label: 'Từ 200.000 ₫', predicate: product => product.price >= 200_000 },
]);
