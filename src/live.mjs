import { createHmac, randomBytes } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';

// Clients receive an opaque subscription key through an already authorized HTTP
// response. Messages only invalidate cached views. Each view then reads its own API.
const secret = randomBytes(32);
const rooms = new Map();
export function liveTopic(eventId) {
  return createHmac('sha256', secret).update(eventId).digest('hex');
}
export function notifyEvent(eventId) {
  for (const socket of rooms.get(liveTopic(eventId)) || []) {
    if (socket.readyState === WebSocket.OPEN) socket.send('refresh');
  }
}
export function attachLive(server, {publicOrigin,apiOrigin} = {}) {
  const sockets = new WebSocketServer({server, path:'/live', maxPayload:256,
    verifyClient:({origin,req})=>!publicOrigin ||
      (origin===publicOrigin && 'https://'+req.headers.host===apiOrigin)
  });
  sockets.on('connection', socket => {
    const timeout = setTimeout(() => socket.close(1008), 10000);
    let topic;
    socket.on('error', () => socket.terminate());
    socket.on('message', (data, binary) => {
      const key = data.toString();
      if (topic || binary || !/^[a-f0-9]{64}$/.test(key)) return socket.close(1008);
      clearTimeout(timeout);
      topic = key;
      if (!rooms.has(key)) rooms.set(key, new Set());
      rooms.get(key).add(socket);
      socket.send('refresh'); // Catch changes between the initial read and subscribing.
    });
    socket.on('close', () => {
      clearTimeout(timeout);
      const room = rooms.get(topic);
      room?.delete(socket);
      if (room?.size === 0) rooms.delete(topic);
    });
  });
  return () => {
    sockets.close();
    for (const socket of sockets.clients) socket.terminate();
  };
}
