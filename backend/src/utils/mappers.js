/**
 * Chuyển đổi dòng dữ liệu từ PostgreSQL sang DTO khớp 100% với model phía client & admin-web.
 */

export function mapProductRow(row) {
  return {
    id: Number(row.id),
    group: row.product_group,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    description: row.description || '',
    image: row.image || '',
    active: row.active !== false,
  };
}

export function mapCategoryRow(row) {
  return {
    id: row.id,
    type: row.type,
    label: row.label,
  };
}

export function mapAddressRow(row) {
  return {
    id: row.id,
    ownerPhone: row.owner_phone,
    provinceCity: row.province_city,
    detailAddress: row.detail_address,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    isDefault: Boolean(row.is_default),
    createdAt: new Date(row.created_at).getTime(),
  };
}

export function mapOrderRow(row) {
  return {
    id: row.id,
    customerName: row.customer_name,
    phone: row.customer_phone,
    recipientName: row.recipient_name || row.customer_name,
    recipientPhone: row.recipient_phone || row.customer_phone,
    shippingAddress: row.shipping_address || '',
    address: row.shipping_address || '',
    note: row.note || '',
    estimatedDelivery: row.estimated_delivery || '',
    adminNote: row.admin_note || '',
    lines: Array.isArray(row.lines) ? row.lines : [],
    totalAmount: Number(row.total_amount) || 0,
    status: row.status,
    createdAt: new Date(row.created_at).getTime(),
  };
}

export function mapFeedbackRow(row) {
  return {
    id: row.id,
    rowNumber: row.sheet_row_number ? Number(row.sheet_row_number) : null,
    fullName: row.full_name || 'Khách ghé thăm',
    email: row.email || '',
    message: row.message || '',
    status: row.status || 'unread',
    createdAt: new Date(row.created_at).getTime(),
  };
}
