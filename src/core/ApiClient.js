const SESSION_TOKEN_STORAGE_KEY = 'lildaisy.session.token.v1';

function resolveDefaultBaseUrl() {
  if (typeof window === 'undefined') return 'http://localhost:3000';
  const { protocol, hostname, port } = window.location;
  if (protocol === 'file:') return 'http://localhost:3000';
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && port && port !== '3000') {
    return `http://${hostname}:3000`;
  }
  return '';
}

/**
 * ApiClient — Giao tiếp HTTP JSON + phiên đăng nhập + Server-Sent Events với Node.js Backend.
 */
export class ApiClient {
  /**
   * @param {object} [options]
   * @param {string} [options.baseUrl]
   */
  constructor({ baseUrl = resolveDefaultBaseUrl() } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.isOnline = true;
  }

  getSessionToken() {
    try {
      return window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  }

  setSessionToken(token) {
    try {
      if (token) {
        window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, String(token));
      } else {
        window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  /**
   * Gửi yêu cầu JSON tới Backend API.
   * @param {string} endpoint
   * @param {object} [options]
   * @param {string} [options.method='GET']
   * @param {any} [options.body]
   */
  async request(endpoint, { method = 'GET', body } = {}) {
    const headers = { Accept: 'application/json' };
    const token = this.getSessionToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    this.isOnline = true;
    const data = await response.json().catch(() => ({}));
    return { status: response.status, ok: response.ok && data.ok !== false, data };
  }

  /**
   * Đăng ký nhận sự kiện thời gian thực từ PostgreSQL Backend qua SSE.
   * @param {(topic: string, payload: Record<string, any>) => void} onEvent
   * @returns {() => void} Hàm hủy kết nối
   */
  subscribeEvents(onEvent) {
    if (typeof EventSource === 'undefined') return () => {};
    const source = new EventSource(`${this.baseUrl}/api/events`, { withCredentials: true });
    source.onmessage = event => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.topic) {
          onEvent(parsed.topic, parsed);
        }
      } catch {
        // Bỏ qua gói tin không hợp lệ
      }
    };
    return () => source.close();
  }
}
