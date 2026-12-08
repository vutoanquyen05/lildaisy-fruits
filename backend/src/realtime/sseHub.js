/** @type {Set<import('express').Response>} */
const clients = new Set();

/**
 * Kết nối kênh Server-Sent Events (/api/events) để đồng bộ tức thì giữa khách hàng và admin-web.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export function subscribeSse(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
  clients.add(res);

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
}

/**
 * Phát thông báo thay đổi dữ liệu tới mọi tab đang mở.
 * @param {string} topic
 * @param {Record<string, any>} [payload={}]
 */
export function broadcastEvent(topic, payload = {}) {
  const frame = `event: message\ndata: ${JSON.stringify({ topic, ...payload, ts: Date.now() })}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}
