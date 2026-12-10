const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const PHOTON_BASE = 'https://photon.komoot.io/api/';
const OLC_ALPHABET = '23456789CFGHJMPQRVWX';
const OLC_PAIR_RESOLUTIONS = [20.0, 1.0, 0.05, 0.0025, 0.000125];
const DEFAULT_REF_CENTER = Object.freeze({ lat: 10.776889, lng: 106.700806 });

function normalizeCityLabel(city) {
  const clean = String(city || '').trim();
  if (/^ho chi minh city$/i.test(clean)) return 'Thành phố Hồ Chí Minh';
  if (/^ha noi$|^hanoi$/i.test(clean)) return 'Thành phố Hà Nội';
  if (/^da nang$/i.test(clean)) return 'Thành phố Đà Nẵng';
  return clean;
}

function normalizeSearchFold(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * MapLocationService — Hỗ trợ định vị GPS, phân tích tọa độ/Plus Code/link Google Maps,
 * gợi ý tìm kiếm địa điểm và tách thành Tỉnh/Thành phố + địa chỉ chi tiết.
 */
export class MapLocationService {
  /**
   * Trích xuất cặp tọa độ { lat, lng } từ chuỗi tọa độ hoặc đường dẫn Google Maps.
   * Hỗ trợ: "@10.7995,106.6789", "q=10.7995,106.6789", "!3d10.7995!4d106.6789", "10.7995, 106.6789"
   * và mã Plus Code đầy đủ (VD: "7P28QMWJ+W7").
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

    const fullPlusMatch = text.toUpperCase().match(/\b([23456789CFGHJMPQRVWX]{8}\+[23456789CFGHJMPQRVWX]{2,3})\b/);
    if (fullPlusMatch) {
      return this.#decodeFullPlusCode(fullPlusMatch[1]);
    }

    return null;
  }

  /**
   * Tách Plus Code rút gọn + địa danh đi kèm (VD: "QMWJ+W7 Cầu Kiệu, Hồ Chí Minh").
   * @param {string} input
   */
  parseShortPlusCode(input) {
    const match = String(input || '')
      .trim()
      .match(/\b([23456789CFGHJMPQRVWX]{4,6}\+[23456789CFGHJMPQRVWX]{2,3})\b/i);
    if (!match) return null;
    const code = match[1].toUpperCase();
    const locality = String(input || '')
      .replace(match[0], ' ')
      .replace(/^[,;\s]+|[,;\s]+$/g, '')
      .trim();
    return { code, locality };
  }

  /**
   * Trích xuất tên địa điểm từ URL Google Maps nếu URL không chứa tọa độ trực tiếp.
   * @param {string} rawUrl
   * @returns {string}
   */
  extractPlaceQueryFromGoogleUrl(rawUrl) {
    try {
      const url = new URL(rawUrl);
      if (!/google\./i.test(url.hostname)) return '';
      const qParam = url.searchParams.get('q') || url.searchParams.get('query') || '';
      if (qParam && !this.parseCoordinates(qParam)) {
        return qParam.trim();
      }
      const placeMatch = url.pathname.match(/\/maps\/place\/([^/]+)/i);
      if (placeMatch) {
        return decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      }
      return '';
    } catch {
      return '';
    }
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
   * Phân giải dữ liệu người dùng nhập (tọa độ, Plus Code, link Google Maps hoặc tên địa điểm).
   * @param {string} rawInput
   */
  async resolveInput(rawInput) {
    const cleanInput = String(rawInput || '').trim();
    if (!cleanInput) {
      throw new Error('Vui lòng nhập địa điểm, Plus Code, tọa độ hoặc dán link Google Maps.');
    }

    const coords = this.parseCoordinates(cleanInput);
    if (coords) {
      return this.resolveByCoordinates(coords.lat, coords.lng);
    }

    let searchInput = cleanInput;
    if (/^https?:\/\//i.test(cleanInput)) {
      const extracted = this.extractPlaceQueryFromGoogleUrl(cleanInput);
      if (!extracted) {
        throw new Error(
          'Link rút gọn chưa chứa tọa độ trực tiếp. Hãy mở link trên Google Maps và copy tọa độ (VD: 10.7995, 106.6789) hoặc URL đầy đủ có @lat,lng.'
        );
      }
      const extractedCoords = this.parseCoordinates(extracted);
      if (extractedCoords) {
        return this.resolveByCoordinates(extractedCoords.lat, extractedCoords.lng);
      }
      searchInput = extracted;
    }

    const shortPlus = this.parseShortPlusCode(searchInput);
    if (shortPlus) {
      let refLat = DEFAULT_REF_CENTER.lat;
      let refLng = DEFAULT_REF_CENTER.lng;
      if (shortPlus.locality) {
        const refPhoton = await this.#searchPhoton(shortPlus.locality, { limit: 1 }).catch(() => []);
        if (refPhoton.length > 0) {
          refLat = Number(refPhoton[0].geometry.coordinates[1]);
          refLng = Number(refPhoton[0].geometry.coordinates[0]);
        } else {
          const refMatches = await this.#searchNominatim(shortPlus.locality, 1).catch(() => []);
          if (refMatches.length > 0) {
            refLat = Number(refMatches[0].lat);
            refLng = Number(refMatches[0].lon);
          }
        }
      }
      const recovered = this.#recoverAndDecodePlusCode(shortPlus.code, refLat, refLng);
      if (recovered) {
        return this.resolveByCoordinates(recovered.lat, recovered.lng);
      }
    }

    const photonList = await this.#searchPhoton(searchInput, { limit: 5 }).catch(() => []);
    if (photonList.length > 0) {
      return this.#formatPhotonFeature(photonList[0], searchInput).resolved;
    }

    const list = await this.#searchNominatim(searchInput, 1).catch(() => []);
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Không tìm thấy vị trí phù hợp. Hãy thử nhập rõ tên đường, quận/phường hoặc tọa độ.');
    }

    return this.#formatGeocodeResult(list[0], Number(list[0].lat), Number(list[0].lon));
  }

  /**
   * Gợi ý danh sách địa điểm liên quan trùng khớp khi gõ tìm kiếm (giống Google Maps).
   * @param {string} rawQuery
   * @param {{ signal?: AbortSignal, centerLat?: number, centerLng?: number }} [options]
   */
  async suggestPlaces(rawQuery, { signal, centerLat, centerLng } = {}) {
    const clean = String(rawQuery || '').trim();
    if (clean.length < 2) return [];

    // Hỗ trợ gợi ý ngay nếu người dùng dán tọa độ, link Google Maps hoặc Plus Code
    const directCoords = this.parseCoordinates(clean);
    if (directCoords) {
      const resolved = await this.resolveByCoordinates(directCoords.lat, directCoords.lng, { signal });
      return [
        {
          title: resolved.detailAddress || resolved.coordsText,
          subtitle: resolved.provinceCity || 'Vị trí theo tọa độ',
          resolved,
        },
      ];
    }

    if (/^https?:\/\//i.test(clean)) {
      const extracted = this.extractPlaceQueryFromGoogleUrl(clean);
      if (!extracted) return [];
      const extractedCoords = this.parseCoordinates(extracted);
      if (extractedCoords) {
        const resolved = await this.resolveByCoordinates(extractedCoords.lat, extractedCoords.lng, {
          signal,
        });
        return [
          {
            title: resolved.detailAddress || resolved.coordsText,
            subtitle: resolved.provinceCity || 'Từ liên kết Google Maps',
            resolved,
          },
        ];
      }
    }

    const shortPlus = this.parseShortPlusCode(clean);
    if (shortPlus) {
      let refLat = centerLat ?? DEFAULT_REF_CENTER.lat;
      let refLng = centerLng ?? DEFAULT_REF_CENTER.lng;
      if (shortPlus.locality) {
        const refPhoton = await this.#searchPhoton(shortPlus.locality, { limit: 1, signal }).catch(
          () => []
        );
        if (refPhoton.length > 0) {
          refLat = Number(refPhoton[0].geometry.coordinates[1]);
          refLng = Number(refPhoton[0].geometry.coordinates[0]);
        }
      }
      const recovered = this.#recoverAndDecodePlusCode(shortPlus.code, refLat, refLng);
      if (recovered) {
        const resolved = await this.resolveByCoordinates(recovered.lat, recovered.lng, { signal });
        return [
          {
            title: `${shortPlus.code} — ${resolved.detailAddress || resolved.coordsText}`,
            subtitle: resolved.provinceCity || 'Plus Code Google Maps',
            resolved,
          },
        ];
      }
      return [];
    }

    // Ưu tiên Photon (hỗ trợ gõ từng chữ & tiếng Việt không dấu cực nhạy), dự phòng sang Nominatim
    const photonFeatures = await this.#searchPhoton(clean, {
      limit: 10,
      lat: centerLat,
      lon: centerLng,
      signal,
    }).catch(() => []);

    const suggestions = [];
    const seen = new Set();

    for (const feature of photonFeatures) {
      const formatted = this.#formatPhotonFeature(feature, clean);
      const dedupeKey = `${formatted.title}|${formatted.subtitle}`.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      suggestions.push(formatted);
      if (suggestions.length >= 6) break;
    }

    if (suggestions.length > 0) {
      return suggestions;
    }

    const nominatimList = await this.#searchNominatim(clean, 5, {
      signal,
      countryCodes: 'vn',
    }).catch(() => []);

    return nominatimList.map(item => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      const resolved = this.#formatGeocodeResult(item, lat, lng);
      const parts = String(item.display_name || '')
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
      return {
        title: parts.slice(0, 2).join(', ') || resolved.detailAddress || clean,
        subtitle: parts.slice(2).join(', ') || resolved.provinceCity,
        resolved,
      };
    });
  }

  /**
   * Dịch tọa độ (lat, lng) thành Tỉnh/Thành phố và địa chỉ chi tiết.
   * @param {number} lat
   * @param {number} lng
   * @param {{ signal?: AbortSignal }} [options]
   */
  async resolveByCoordinates(lat, lng, { signal } = {}) {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&addressdetails=1&accept-language=vi&lat=${lat}&lon=${lng}`;
    const response = await fetch(url, { signal });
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

  /**
   * Ghép địa chỉ chi tiết và Tỉnh/Thành phố thành chuỗi hiển thị gọn cho ô tìm kiếm.
   * @param {{ provinceCity?: string, detailAddress?: string, coordsText?: string } | null} resolved
   * @returns {string}
   */
  formatAddressText(resolved) {
    if (!resolved) return '';
    const detail = String(resolved.detailAddress || '').trim();
    const province = String(resolved.provinceCity || '').trim();
    if (detail && province) {
      return detail.toLowerCase().includes(province.toLowerCase())
        ? detail
        : `${detail}, ${province}`;
    }
    return detail || province || String(resolved.coordsText || '').trim();
  }

  async #searchPhoton(query, { limit = 8, lat, lon, signal } = {}) {
    const params = new URLSearchParams({
      q: query,
      limit: String(limit),
      lat: String(Number.isFinite(lat) ? lat : DEFAULT_REF_CENTER.lat),
      lon: String(Number.isFinite(lon) ? lon : DEFAULT_REF_CENTER.lng),
    });
    const response = await fetch(`${PHOTON_BASE}?${params.toString()}`, { signal });
    if (!response.ok) return [];
    const data = await response.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const vnOnly = features.filter(f => f?.properties?.countrycode === 'VN');
    return vnOnly.length > 0 ? vnOnly : features;
  }

  #formatPhotonFeature(feature, rawQuery = '') {
    const props = feature?.properties || {};
    const coords = feature?.geometry?.coordinates || [0, 0];
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);

    const rawCity = props.city || props.state || props.county || '';
    const provinceCity = normalizeCityLabel(rawCity);

    // Giữ lại số nhà người dùng đã gõ nếu kết quả khớp trực tiếp với tuyến đường
    let houseNum = String(props.housenumber || '').trim();
    if (!houseNum && props.osm_key === 'highway') {
      const leadNumMatch = String(rawQuery || '')
        .trim()
        .match(/^(\d+[A-Za-zÀ-ỹ/-]{0,6})\s+(.+)/);
      if (leadNumMatch) {
        const restFold = normalizeSearchFold(leadNumMatch[2].split(',')[0]);
        const targetLabel = String(props.name || props.street || '').trim();
        const nameFold = normalizeSearchFold(targetLabel);
        if (
          restFold &&
          nameFold &&
          !/^\d/.test(targetLabel) &&
          (nameFold.includes(restFold) || restFold.includes(nameFold))
        ) {
          houseNum = leadNumMatch[1];
        }
      }
    }

    const primaryName = String(props.name || '').trim();
    const street = String(props.street || '').trim();
    const streetLine =
      houseNum && street && !/^\d/.test(street)
        ? `${houseNum} ${street}`
        : houseNum && primaryName && !/^\d/.test(primaryName) && props.osm_key === 'highway'
          ? `${houseNum} ${primaryName}`
          : '';

    const title = streetLine || (houseNum && street ? `${houseNum} ${street}` : '') || primaryName || street || 'Địa điểm';
    const wardOrDistrict = [props.locality, props.district]
      .map(v => String(v || '').trim())
      .filter((v, idx, arr) => v && v !== title && arr.indexOf(v) === idx)
      .join(', ');

    const detailParts = [
      title,
      street && street !== title && !title.includes(street) ? street : '',
      wardOrDistrict,
    ].filter(Boolean);
    const detailAddress = detailParts.join(', ');
    const subtitle = [wardOrDistrict, provinceCity]
      .filter(Boolean)
      .filter((part, idx, arr) => arr.indexOf(part) === idx)
      .join(', ');

    return {
      title,
      subtitle,
      resolved: {
        lat,
        lng,
        coordsText: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        provinceCity,
        detailAddress,
      },
    };
  }

  async #searchNominatim(query, limit = 1, { signal, countryCodes = '' } = {}) {
    const params = new URLSearchParams({
      format: 'jsonv2',
      addressdetails: '1',
      limit: String(limit),
      'accept-language': 'vi',
      q: query,
    });
    if (countryCodes) {
      params.set('countrycodes', countryCodes);
    }
    const response = await fetch(`${NOMINATIM_BASE}/search?${params.toString()}`, { signal });
    if (!response.ok) {
      throw new Error('Không thể tra cứu địa chỉ lúc này.');
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }

  #recoverAndDecodePlusCode(shortCode, refLat, refLng) {
    const plusIndex = shortCode.indexOf('+');
    if (plusIndex < 2 || plusIndex > 8) return null;
    const prefixLen = 8 - plusIndex;
    const refFull = this.#encodeLatLngToPlusPrefix(refLat, refLng);
    if (!refFull) return null;

    const fullCode = refFull.slice(0, prefixLen) + shortCode;
    const decoded = this.#decodeFullPlusCode(fullCode);
    if (!decoded) return null;

    const range = Math.pow(20, 2 - prefixLen / 2);
    let { lat, lng } = decoded;
    if (refLat + range / 2 < lat) lat -= range;
    else if (refLat - range / 2 > lat) lat += range;
    if (refLng + range / 2 < lng) lng -= range;
    else if (refLng - range / 2 > lng) lng += range;

    return this.#toValidPair(lat.toFixed(6), lng.toFixed(6));
  }

  #encodeLatLngToPlusPrefix(lat, lng) {
    let adjustedLat = Math.max(-90, Math.min(90 - 1e-6, lat)) + 90;
    let adjustedLng = ((((lng + 180) % 360) + 360) % 360);
    let code = '';
    for (let i = 0; i < 4; i++) {
      const res = OLC_PAIR_RESOLUTIONS[i];
      const latDigit = Math.min(19, Math.floor(adjustedLat / res));
      adjustedLat -= latDigit * res;
      const lngDigit = Math.min(19, Math.floor(adjustedLng / res));
      adjustedLng -= lngDigit * res;
      code += OLC_ALPHABET[latDigit] + OLC_ALPHABET[lngDigit];
    }
    return code;
  }

  #decodeFullPlusCode(fullCode) {
    const clean = fullCode.replace('+', '').toUpperCase();
    if (clean.length < 10) return null;
    let south = -90;
    let west = -180;
    let pairRes = 20;
    const pairCount = Math.min(5, Math.floor(clean.length / 2));
    for (let i = 0; i < pairCount; i++) {
      pairRes = OLC_PAIR_RESOLUTIONS[i];
      const latIdx = OLC_ALPHABET.indexOf(clean[i * 2]);
      const lngIdx = OLC_ALPHABET.indexOf(clean[i * 2 + 1]);
      if (latIdx < 0 || lngIdx < 0) return null;
      south += latIdx * pairRes;
      west += lngIdx * pairRes;
    }
    let latHeight = pairRes;
    let lngWidth = pairRes;
    if (clean.length > 10) {
      const ch = OLC_ALPHABET.indexOf(clean[10]);
      if (ch >= 0) {
        latHeight /= 5;
        lngWidth /= 4;
        south += Math.floor(ch / 4) * latHeight;
        west += (ch % 4) * lngWidth;
      }
    }
    return this.#toValidPair((south + latHeight / 2).toFixed(6), (west + lngWidth / 2).toFixed(6));
  }

  #toValidPair(latStr, lngStr) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }
}
