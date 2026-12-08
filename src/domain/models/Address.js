/**
 * Address — Thực thể địa chỉ giao hàng gắn với tài khoản khách hàng.
 */
export class Address {
  /**
   * @param {object} props
   * @param {string} props.id
   * @param {string} props.ownerPhone
   * @param {string} props.provinceCity
   * @param {string} props.detailAddress
   * @param {string} props.contactName
   * @param {string} props.contactPhone
   * @param {boolean} [props.isDefault=false]
   * @param {number} [props.createdAt=Date.now()]
   */
  constructor({
    id,
    ownerPhone,
    provinceCity = '',
    detailAddress = '',
    contactName = '',
    contactPhone = '',
    isDefault = false,
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.ownerPhone = String(ownerPhone || '').trim();
    this.provinceCity = String(provinceCity || '').trim();
    this.detailAddress = String(detailAddress || '').trim();
    this.contactName = String(contactName || '').trim();
    this.contactPhone = String(contactPhone || '').trim();
    this.isDefault = Boolean(isDefault);
    this.createdAt = Number(createdAt) || Date.now();
  }

  get contactSummary() {
    return [this.contactName, this.contactPhone].filter(Boolean).join(' · ');
  }

  get fullAddress() {
    return [this.detailAddress, this.provinceCity].filter(Boolean).join(', ');
  }
}
