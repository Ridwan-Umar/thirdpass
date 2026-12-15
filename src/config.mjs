function port(value, fallback) {
  if (!value) return fallback;
  if (!/^\d+$/.test(value) || Number(value) > 65535) throw new Error('Invalid ThirdPass port.');
  return Number(value);
}

function httpsOrigin(value, name) {
  if (!value) throw new Error('Missing '+name);
  const url = new URL(value);
  if (url.protocol!=='https:' || url.href!==url.origin+'/' || url.username || url.password) {
    throw new Error(name+' must be an HTTPS origin without credentials or a path.');
  }
  return url.origin;
}

export function serverConfig(env) {
  const organizerPort = port(env.PORT,4317);
  const host = env.PORTAL_HOST;
  // Vercel proxies /api to Railway. Browsers connect directly for WebSockets.
  // NODE_ENV alone must never expose a developer's local event database.
  if (env.FRONTEND_ORIGIN || env.RAILWAY_PUBLIC_DOMAIN || env.RAILWAY_SERVICE_ID) {
    if (host || env.PORTAL_PORT || env.PORTAL_ORIGIN) throw new Error('Use one listener for the hosted app.');
    if (!env.DATABASE_URL) throw new Error('Hosted mode requires DATABASE_URL.');
    const publicOrigin = httpsOrigin(env.FRONTEND_ORIGIN,'FRONTEND_ORIGIN');
    const domain = env.RAILWAY_PUBLIC_DOMAIN;
    if (!domain || !/^[a-z0-9-]+\.up\.railway\.app$/.test(domain)) {
      throw new Error('Generate a public Railway domain before starting the API.');
    }
    return {organizerPort,publicOrigin,apiOrigin:'https://'+domain,
      listenHost:env.RAILWAY_SERVICE_ID ? '0.0.0.0' : '127.0.0.1'};
  }
  if (!host) {
    if (env.PORTAL_ORIGIN || env.PORTAL_PORT) throw new Error('Set PORTAL_HOST to enable a separate portal.');
    return {organizerPort};
  }
  const portalPort = port(env.PORTAL_PORT,4318);
  if (organizerPort && organizerPort === portalPort) throw new Error('Use separate organizer and portal ports.');
  let origin = null;
  if (env.PORTAL_ORIGIN) {
    const url = new URL(env.PORTAL_ORIGIN);
    if (!['https:','http:'].includes(url.protocol) || url.href !== url.origin + '/') {
      throw new Error('PORTAL_ORIGIN must be an HTTP or HTTPS origin without credentials or a path.');
    }
    origin = url.origin;
  } else if (host !== '127.0.0.1') {
    throw new Error('Set PORTAL_ORIGIN for a network portal.');
  }
  return {organizerPort, portal:{host,port:portalPort,origin}};
}

export function allowedRequest(req, {publicOrigin,apiOrigin}) {
  const host = req.get('host');
  const origin = req.get('origin');
  if (publicOrigin) {
    if (!req.secure || 'https://'+host!==apiOrigin) return false;
    if (req.method!=='GET' && req.method!=='HEAD' && !origin) return false;
  } else if (!['localhost','127.0.0.1','[::1]'].includes(req.hostname)) return false;
  return (!origin || origin===(publicOrigin || req.protocol+'://'+host)) &&
    req.get('sec-fetch-site')!=='cross-site';
}
