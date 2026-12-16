self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || new URL(event.request.url).pathname !== '/portal-app') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ThirdPass offline</title><style>body{background:#1c1c1e;color:#faf7f0;font:17px/1.5 system-ui;margin:12vh 8vw}main{max-width:35rem}h1{font-size:2.6rem;font-weight:450;line-height:1.1;letter-spacing:-.05em}button{background:#f4ff74;color:#1c1c1e;border:none;border-radius:40px;padding:12px 24px;font:inherit}</style><main><h1>You’re offline.</h1><p>Reconnect, then reload to see your latest timetable.</p><button onclick="location.reload()">Reload</button></main></html>',
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
