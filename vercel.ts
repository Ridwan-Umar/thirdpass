// Only the public Railway URL goes to the browser. Store DATABASE_URL on Railway.
const api = process.env.THIRDPASS_API_ORIGIN;
if (!api || !/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(api)) {
  throw new Error('Set THIRDPASS_API_ORIGIN to the HTTPS Railway service origin without a trailing slash.');
}
const socket = api.replace('https:', 'wss:');

export const config = {
  framework: null,
  installCommand: 'npm ci --include=dev',
  buildCommand: 'npm run build:frontend',
  outputDirectory: 'dist/frontend',
  rewrites: [
    { source: '/api/:path*', destination: api + '/api/:path*' },
    { source: '/portal-app', destination: '/index.html' }
  ],
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Content-Security-Policy', value: "default-src 'self'; connect-src 'self' " + socket +
        "; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" }
    ]
  }]
};
