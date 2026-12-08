const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

/**
 * MapLocationService — Hỗ trợ định vị GPS, phân tích tọa độ/link bản đồ
 * và tách thành Tỉnh/Thành phố + địa chỉ chi tiết.
 */
export class MapLocationService {
  /**
   * Trích xuất cặp tọa độ { lat, lng } từ chuỗi tọa độ hoặc đường dẫn Google Maps.
   * Hỗ trợ các dạng phổ biến: "@10.7995,106.6789", "q=10.7995,106.6789", "!3d10.7995!4d106.6789", "10.7995, 106.6789".
   * @param {string} input
   * @returns {{ lat: number, lng: number } | null}
   */
  parseCoordinates(input) {
    const text = String(input || '').trim();
    if (!text) return null;

    const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (bangMatch) {
      return this.#toValidPair(bangMatch[1], bangMatch[2]);
    }

    const atOrQueryMatch = text.match(/(?:@|[?&](?:q|ll|center)=)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (atOrQueryMatch) {
      return this.#toValidPair(atOrQueryMatch[1], atOrQueryMatch[2]);
    }

    const plainMatch = text.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (plainMatch) {
      return this.#toValidPair(plainMatch[1], plainMatch[2]);
    }

    return null;
  }

  /**
   * Lấy vị trí hiện tại từ trình duyệt rồi phân giải địa chỉ.
   */
  async locateCurrentPosition() {
    if (!navigator.geolocation) {
      throw new Error('Trình duyệt không hỗ trợ định vị GPS.');
    }

    const position = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      });
    }).catch(err => {
      if (err && err.code === 1) {
        throw new Error('Bạn chưa cấp quyền vị trí. Vui lòng bấm trực tiếp lên bản đồ hoặc tìm địa điểm.');
      }
      throw new Error('Không lấy được vị trí hiện tại. Vui lòng bấm trực tiếp lên bản đồ hoặc tìm địa điểm.');
    });

    const lat = Number(position.coords.latitude.toFixed(6));
    const lng = Number(position.coords.longitude.toFixed(6));
    return this.resolveByCoordinates(lat, lng);
  }

  /**
   * Phân giải dữ liệu người dùng nhập (tọa độ, link Google Maps hoặc tên địa điểm).
   * @param {string} rawInput
   */
  async resolveInput(rawInput) {
    const cleanInput = String(rawInput || '').trim();
    if (!cleanInput) {
      throw new Error('Vui lòng nhập tên địa điểm, tọa độ hoặc dán link Google Maps.');
    }

    const coords = this.parseCoordinates(cleanInput);
    if (coords) {
      return this.resolveByCoordinates(coords.lat, coords.lng);
    }

    if (/^https?:\/\//i.test(cleanInput)) {
      throw new Error(
        'Link rút gọn chưa chứa tọa độ trực tiếp. Hãy mở link trên Google Maps và copy tọa độ (VD: 10.7995, 106.6789) hoặc URL đầy đủ có @lat,lng.'
      );
    }

    const searchUrl = `${NOMINATIM_BASE}/search?format=jsonv2&addressdetails=1&limit=1&accept-language=vi&q=${encodeURIComponent(cleanInput)}`;
    const response = await fetch(searchUrl);
    if (!response.ok) {
      throw new Error('Không thể tra cứu địa chỉ lúc này.');
    }
    const list = await response.json();
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Không tìm thấy vị trí phù hợp. Hãy thử nhập rõ tên đường, quận/phường hoặc tọa độ.');
    }

    return this.#formatGeocodeResult(list[0], Number(list[0].lat), Number(list[0].lon));
  }

  /**
   * Dịch tọa độ (lat, lng) thành Tỉnh/Thành phố và địa chỉ chi tiết.
   * @param {number} lat
   * @param {number} lng
   */
  async resolveByCoordinates(lat, lng) {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&addressdetails=1&accept-language=vi&lat=${lat}&lon=${lng}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Không thể dịch tọa độ thành địa chỉ lúc này.');
    }
    const data = await response.json();
    return this.#formatGeocodeResult(data, lat, lng);
  }

  #formatGeocodeResult(data, lat, lng) {
    const addr = data?.address || {};
    const provinceCity =
      addr.city ||
      addr.state ||
      addr.province ||
      addr.county ||
      '';

    const ward =
      addr.suburb ||
      addr.quarter ||
      addr.neighbourhood ||
      addr.village ||
      addr.town ||
      addr.city_district ||
      '';

    const detailParts = [
      addr.house_number,
      addr.road || addr.pedestrian,
      addr.building || addr.amenity,
      ward,
      addr.city_district && addr.city_district !== ward ? addr.city_district : '',
    ].filter(Boolean);

    const coordsText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    const detailAddress = detailParts.join(', ') || String(data?.display_name || '').trim();

    return {
      lat,
      lng,
      coordsText,
      provinceCity: String(provinceCity).trim(),
      detailAddress: String(detailAddress).trim(),
    };
  }

  #toValidPair(latStr, lngStr) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }
}
