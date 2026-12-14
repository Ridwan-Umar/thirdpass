function port(value, fallback) {
  if (!value) return fallback;
  if (!/^\d+$/.test(value) || Number(value) > 65535) throw new Error('Invalid ThirdPass port.');
  return Number(value);
}

export function serverConfig(env) {
  const organizerPort = port(env.PORT,4317);
  const host = env.PORTAL_HOST;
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
