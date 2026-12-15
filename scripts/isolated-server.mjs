import { fork } from 'node:child_process';
import { once } from 'node:events';

// Keep rehearsals off the organizer's ports, even with a network portal in .env.
export async function startTestServer(databaseUrl, root = process.cwd(), hosted = false) {
  const server = fork('server.mjs',[],{
    cwd:root, execArgv:[], silent:true, windowsHide:true,
    env:{...process.env,NODE_ENV:'production',DATABASE_URL:databaseUrl,
      FRONTEND_ORIGIN:hosted?'https://expo.example.test':'',
      RAILWAY_PUBLIC_DOMAIN:hosted?'thirdpass-test.up.railway.app':'',RAILWAY_SERVICE_ID:'',
      PORT:'0',PORTAL_HOST:hosted?'':'127.0.0.1',PORTAL_PORT:hosted?'':'0',PORTAL_ORIGIN:''}
  });
  server.stdout.resume();
  server.stderr.pipe(process.stderr,{end:false});
  const ended = once(server,'exit');
  const timer = setTimeout(() => server.kill(),15000);
  try {
    const [addresses] = await Promise.race([
      once(server,'message'),
      ended.then(() => { throw new Error('ThirdPass stopped before opening its listeners.'); })
    ]);
    return {
      ...addresses,
      async stop() {
        if (server.connected) server.disconnect();
        const deadline = setTimeout(() => server.kill(),12000);
        try {
          const [code] = await ended;
          if (code !== 0) throw new Error('ThirdPass did not shut down cleanly.');
        } finally { clearTimeout(deadline); }
      }
    };
  } finally { clearTimeout(timer); }
}
