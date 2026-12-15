import { useEffect, useRef, useState } from 'react';

// WebSockets signal a change; the authenticated HTTP read is the source of truth.
export function useLiveView(path, token) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const refresh = useRef(() => Promise.resolve());
  useEffect(() => {
    let socket, topic, reconnect, latest = 0;
    const lifetime = new AbortController();
    function connect(key) {
      if (!key || (key === topic && socket && socket.readyState <= WebSocket.OPEN)) return;
      socket?.close();
      topic = key;
      const url = new URL('/live',typeof LIVE_ORIGIN==='undefined' ? location.origin : LIVE_ORIGIN);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const next = new WebSocket(url);
      socket = next;
      next.onopen = () => next.send(key);
      next.onmessage = read;
      next.onclose = () => {
        if (lifetime.signal.aborted || socket !== next) return;
        socket = null;
        clearTimeout(reconnect);
        reconnect = setTimeout(read, 1500);
      };
    }
    async function read() {
      const version = ++latest;
      try {
        const response = await fetch(path,{
          headers: token ? {Authorization:'Bearer '+token} : {},
          signal:lifetime.signal, cache:'no-store'
        });
        const body = await response.json();
        if (version !== latest || lifetime.signal.aborted) return;
        if (!response.ok) throw new Error(body.error || 'Could not load this view.');
        setData(body);
        setError('');
        connect(response.headers.get('X-Live-Topic'));
      } catch (err) {
        if (!lifetime.signal.aborted && version === latest) setError(err.message);
      }
    }
    refresh.current = read;
    read();
    const fallback = setInterval(() => { if (socket?.readyState !== WebSocket.OPEN) read(); },15000);
    window.addEventListener('focus',read);
    window.addEventListener('online',read);
    return () => {
      lifetime.abort();
      socket?.close();
      clearInterval(fallback);
      clearTimeout(reconnect);
      window.removeEventListener('focus',read);
      window.removeEventListener('online',read);
    };
  },[path,token]);
  return {data,error,refresh:() => refresh.current()};
}
