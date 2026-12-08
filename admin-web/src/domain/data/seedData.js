import { PRODUCT_GROUPS } from '../models/AdminProduct.js';
import { ORDER_STATUS } from '../models/Order.js';

/**
 * Tạo đường dẫn ảnh WebP mặc định khớp với thư mục images ở thư mục gốc.
 * @param {number} id
 */
export function getSeedProductImage(id) {
  const numId = Number(id);
  if (numId >= 1 && numId <= 12) {
    return `../images/basket/basket-${numId}.webp`;
  }
  if (numId >= 101 && numId <= 112) {
    return `../images/fruit/fruit-${numId - 100}.webp`;
  }
  if (numId >= 201 && numId <= 212) {
    return `../images/box/box-${numId - 200}.webp`;
  }
  return '';
}

/**
 * Dữ liệu khởi tạo ban đầu khớp với danh mục thực tế của trang khách hàng.
 */
const RAW_INITIAL_PRODUCTS = [
  // Giỏ quà tặng
  { id: 1, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Hồng Ngọc', category: 'Tri ân', price: 950000, description: 'Táo đỏ, nho tím, cam và lê. Giỏ mây, nơ lụa đỏ rượu và hoa baby trắng.', active: true },
  { id: 2, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ An Nhiên', category: 'Thăm hỏi', price: 650000, description: 'Nho xanh, táo xanh, kiwi vàng và lê. Giỏ nan sáng màu, nơ xanh rêu và hoa cúc trắng.', active: true },
  { id: 3, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Nắng Hồng', category: 'Sinh nhật', price: 790000, description: 'Đào, dâu tây, mận đỏ và táo đỏ. Giỏ mây hồng phấn cùng nơ satin đồng màu.', active: true },
  { id: 4, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Mùa Thương', category: 'Tri ân', price: 1050000, description: 'Nho tím, cam, lê vàng và xoài. Giỏ mây nâu sẫm, giấy lót kem và nơ lụa kem.', active: true },
  { id: 5, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Ban Mai', category: 'Thăm hỏi', price: 720000, description: 'Nho đỏ, lựu đỏ, cherry và táo đỏ. Giỏ mây nâu trầm và nơ tím mận.', active: true },
  { id: 6, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Viên Mãn', category: 'Sinh nhật', price: 1250000, description: 'Lê Hàn Quốc, cam, xoài và nho xanh. Giỏ dây bện tự nhiên, hoa cúc trắng và nơ kem.', active: true },
  { id: 7, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Đào Xuân', category: 'Sinh nhật', price: 890000, description: 'Táo đỏ, việt quất, lê xanh và đào. Giỏ mây sáng màu và nơ hồng đất.', active: true },
  { id: 8, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Tâm Giao', category: 'Tri ân', price: 990000, description: 'Lê xanh, táo đỏ, nho xanh và mận vàng. Giỏ nan sáng màu và nơ xanh bạc hà.', active: true },
  { id: 9, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Nắng Mai', category: 'Thăm hỏi', price: 690000, description: 'Táo đỏ, nho tím, cam, lê và dâu tây. Giỏ mây, hoa cúc trắng và nơ cam đất.', active: true },
  { id: 10, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Thanh An', category: 'Thăm hỏi', price: 1090000, description: 'Lựu đỏ, lê vàng, dâu tây và nho tím. Giỏ mây nâu ấm, hoa baby trắng và nơ hồng san hô.', active: true },
  { id: 11, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Tím Mộng', category: 'Sinh nhật', price: 850000, description: 'Xoài vàng, nho xanh, cam và táo đỏ. Giỏ đan quai hai bên, lá bạc hà và nơ kem vàng.', active: true },
  { id: 12, group: PRODUCT_GROUPS.BASKETS, name: 'Giỏ Phúc Lộc', category: 'Tri ân', price: 1190000, description: 'Lựu đỏ, lê vàng, dâu tây và nho tím. Giỏ mây nâu ấm viền hoa baby trắng và nơ hồng san hô.', active: true },

  // Hộp quà tặng
  { id: 201, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Ánh Kim', category: 'Tri ân', price: 790000, description: 'Nho đen, táo Fuji, lê vàng và mận đỏ. Hộp đỏ đô, nơ vàng champagne.', active: true },
  { id: 202, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Bạch Ngọc', category: 'Sinh nhật', price: 690000, description: 'Dâu tây, đào hồng, táo Gala và kiwi vàng. Hộp trắng kem, nơ hồng pastel.', active: true },
  { id: 203, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Thanh Thảo', category: 'Thăm hỏi', price: 880000, description: 'Nho xanh mẫu đơn, xoài vàng, lê xanh và cam vàng. Hộp xanh rêu nhạt, nơ kem bơ.', active: true },
  { id: 204, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Thịnh Vượng', category: 'Tri ân', price: 820000, description: 'Việt quất, lê Hàn Quốc, quýt vàng và táo xanh. Hộp xanh navy, nơ vàng đồng.', active: true },
  { id: 205, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Tâm Tình', category: 'Sinh nhật', price: 760000, description: 'Nho đỏ, lựu đỏ, xuân đào và táo đỏ. Hộp hồng đất, nơ đỏ rượu.', active: true },
  { id: 206, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Nắng Thu', category: 'Thăm hỏi', price: 650000, description: 'Nho tím, xoài vàng, cam vàng và kiwi vàng. Hộp vàng kraft ấm, nơ nâu socola.', active: true },
  { id: 207, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Bình Yên', category: 'Thăm hỏi', price: 670000, description: 'Nho xanh, đào hồng, táo xanh và quýt vàng. Hộp xanh bạc hà pastel, nơ trắng ngà.', active: true },
  { id: 208, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Trầm Ấm', category: 'Tri ân', price: 740000, description: 'Nho đỏ, cam vàng, táo Fuji và lê Hàn Quốc. Hộp nâu espresso, nơ cam đất.', active: true },
  { id: 209, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Mộng Mơ', category: 'Sinh nhật', price: 680000, description: 'Nho tím, mận đỏ, lê xanh và táo đỏ. Hộp tím lavender nhạt, nơ tím mận.', active: true },
  { id: 210, group: PRODUCT_GROUPS.BOXES, name: 'Hộp San Hô', category: 'Sinh nhật', price: 720000, description: 'Dâu tây, lê Hàn Quốc, quýt vàng và kiwi vàng. Hộp cam san hô nhạt, nơ xanh ô-liu.', active: true },
  { id: 211, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Cát Tường', category: 'Tri ân', price: 950000, description: 'Cherry đỏ, lê Hàn Quốc, lựu đỏ và cam vàng. Hộp xanh lá đậm, nơ vàng đồng.', active: true },
  { id: 212, group: PRODUCT_GROUPS.BOXES, name: 'Hộp Thanh Xuân', category: 'Thăm hỏi', price: 890000, description: 'Nho xanh mẫu đơn, xuân đào, xoài vàng và táo Gala đỏ. Hộp xanh dương pastel, nơ hồng đất.', active: true },

  // Trái cây nhập khẩu
  { id: 101, group: PRODUCT_GROUPS.FRUITS, name: 'Táo Gala (1 kg)', category: 'New Zealand', price: 119000, description: 'Thịt giòn, vị ngọt dịu.', active: true },
  { id: 102, group: PRODUCT_GROUPS.FRUITS, name: 'Cam Navel (1 kg)', category: 'Úc', price: 99000, description: 'Múi mọng nước, thơm nhẹ.', active: true },
  { id: 103, group: PRODUCT_GROUPS.FRUITS, name: 'Nho xanh không hạt (1 kg)', category: 'Mỹ', price: 209000, description: 'Quả xanh giòn mọng, vị ngọt thanh mát.', active: true },
  { id: 104, group: PRODUCT_GROUPS.FRUITS, name: 'Nho đỏ không hạt (1 kg)', category: 'Úc', price: 219000, description: 'Quả căng mọng, ngọt giòn tự nhiên.', active: true },
  { id: 105, group: PRODUCT_GROUPS.FRUITS, name: 'Táo xanh Pháp (1 kg)', category: 'Pháp', price: 135000, description: 'Vỏ xanh bóng, giòn thơm dịu nhẹ.', active: true },
  { id: 106, group: PRODUCT_GROUPS.FRUITS, name: 'Nho đỏ Crimson (1 kg)', category: 'Mỹ', price: 229000, description: 'Trái săn chắc, vị ngọt đậm đà.', active: true },
  { id: 107, group: PRODUCT_GROUPS.FRUITS, name: 'Quýt đường Úc (1 kg)', category: 'Úc', price: 149000, description: 'Vỏ mỏng dễ bóc, vị ngọt thanh mọng nước.', active: true },
  { id: 108, group: PRODUCT_GROUPS.FRUITS, name: 'Đào lông (1 kg)', category: 'Úc', price: 199000, description: 'Vỏ phủ lông mịn, hương thơm dịu.', active: true },
  { id: 109, group: PRODUCT_GROUPS.FRUITS, name: 'Táo Envy (1 kg)', category: 'New Zealand', price: 179000, description: 'Ruột trắng giòn tan, ngọt thơm đặc trưng.', active: true },
  { id: 110, group: PRODUCT_GROUPS.FRUITS, name: 'Lê Hàn Quốc (1 kg)', category: 'Hàn Quốc', price: 139000, description: 'Thịt trắng giòn, nhiều nước.', active: true },
  { id: 111, group: PRODUCT_GROUPS.FRUITS, name: 'Xoài Nam Dok Mai (1 kg)', category: 'Thái Lan', price: 169000, description: 'Thịt vàng mịn, vị ngọt thơm ít xơ.', active: true },
  { id: 112, group: PRODUCT_GROUPS.FRUITS, name: 'Lựu đỏ (1 kg)', category: 'Mỹ', price: 189000, description: 'Hạt đỏ mọng, vị ngọt thanh.', active: true },
];

export const INITIAL_PRODUCTS = RAW_INITIAL_PRODUCTS.map(item => ({
  ...item,
  image: getSeedProductImage(item.id),
}));

export const INITIAL_ORDERS = [
  {
    id: 'ld2601a4',
    customerName: 'Nguyễn Minh Thư',
    phone: '0908123456',
    address: '45 Phan Xích Long, P.2, Q. Phú Nhuận, TP.HCM',
    lines: ['1 × Giỏ Hồng Ngọc (950.000 ₫)', '1 × Nho xanh không hạt (1 kg) (209.000 ₫)'],
    totalAmount: 1159000,
    note: 'Viết thiệp: Chúc mừng sinh nhật mẹ yêu thật nhiều sức khỏe.',
    status: ORDER_STATUS.PENDING,
    createdAt: Date.now() - 45 * 60 * 1000,
  },
  {
    id: 'ld26019e',
    customerName: 'Trần Hoàng Nam',
    phone: '0912789321',
    address: '118 Lê Văn Sỹ, P.10, Q. Phú Nhuận, TP.HCM',
    lines: ['1 × Hộp Ánh Kim (790.000 ₫)'],
    totalAmount: 790000,
    note: 'Giao trước 16h giúp anh, gọi trước khi tới.',
    status: ORDER_STATUS.PENDING,
    createdAt: Date.now() - 3 * 60 * 60 * 1000,
  },
  {
    id: 'ld26018b',
    customerName: 'Lê Phương Anh',
    phone: '0938654987',
    address: '22 Trần Quốc Thảo, Q.3, TP.HCM',
    lines: ['1 × Giỏ An Nhiên (650.000 ₫)', '2 × Táo Envy (1 kg) (358.000 ₫)'],
    totalAmount: 1008000,
    note: 'Thiệp ghi: Kính chúc cô chú luôn bình an và mạnh khỏe.',
    status: ORDER_STATUS.DELIVERED,
    createdAt: Date.now() - 26 * 60 * 60 * 1000,
  },
  {
    id: 'ld260172',
    customerName: 'Nguyễn Minh Thư',
    phone: '0908123456',
    address: '45 Phan Xích Long, P.2, Q. Phú Nhuận, TP.HCM',
    lines: ['1 × Hộp Bạch Ngọc (690.000 ₫)'],
    totalAmount: 690000,
    note: '',
    status: ORDER_STATUS.DELIVERED,
    createdAt: Date.now() - 4 * 24 * 60 * 60 * 1000,
  },
];
