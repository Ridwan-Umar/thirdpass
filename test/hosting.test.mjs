import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import pg from 'pg';
import WebSocket from 'ws';
import { serverConfig } from '../src/config.mjs';
import { benchmarkEvent } from '../examples/benchmark.mjs';
import { startTestServer } from '../scripts/isolated-server.mjs';

const origin = 'https://expo.example.test';
const host = 'thirdpass-test.up.railway.app';
test('Railway uses its assigned port and requires a public domain and HTTPS frontend',()=>{
  const env = {RAILWAY_SERVICE_ID:'test',PORT:'10000',DATABASE_URL:'postgres://db.example.test/expo',
    RAILWAY_PUBLIC_DOMAIN:host,FRONTEND_ORIGIN:origin};
  assert.deepEqual(serverConfig(env),{organizerPort:10000,listenHost:'0.0.0.0',publicOrigin:origin,apiOrigin:'https://'+host});
  for (const invalid of [{DATABASE_URL:''},{FRONTEND_ORIGIN:''},{RAILWAY_PUBLIC_DOMAIN:''},
    {RAILWAY_PUBLIC_DOMAIN:'https://'+host},{RAILWAY_PUBLIC_DOMAIN:host+'.invalid'},
    {FRONTEND_ORIGIN:'http://expo.example.test'},{FRONTEND_ORIGIN:origin+'/path'},{PORTAL_HOST:'127.0.0.1'}]) {
    assert.throws(()=>serverConfig({...env,...invalid}));
  }
});

// Exercise the headers that reach Express after TLS termination. The test
// service stays on loopback and never contacts a hosting provider.
test('hosted sessions, portals and socket origins work behind a proxy',{
  skip:!process.env.THIRDPASS_TEST_DATABASE_URL,timeout:30000
},async t=>{
  const url = new URL(process.env.THIRDPASS_TEST_DATABASE_URL);
  const schema = 'thirdpass_proxy_'+randomUUID().replaceAll('-','');
  const db = new pg.Client({connectionString:url.href});
  await db.connect();
  let server;
  t.after(async()=>{
    try { await server?.stop(); }
    finally {
      try { await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE'); }
      finally { await db.end(); }
    }
  });
  await db.query('CREATE SCHEMA '+schema);
  url.searchParams.set('options','-c search_path='+schema);
  server = await startTestServer(url.href,process.cwd(),true);
  function call(path,body,extra={}) {
    return new Promise((resolve,reject)=>{
      const headers = {host,origin,'x-forwarded-proto':'https','content-type':'application/json',...extra};
      const req = request(server.organizer+'/api/events'+path,{method:body?'POST':'GET',headers},res=>{
        let data = '';
        res.setEncoding('utf8');
        res.on('data',chunk=>data+=chunk);
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,
          data:res.headers['content-type']?.includes('application/json') ? JSON.parse(data) : data}));
      });
      req.on('error',reject);
      req.end(body && JSON.stringify(body));
    });
  }
  assert.equal((await fetch(server.organizer+'/readyz')).status,200);
  assert.equal((await call('')).status,401);
  for (const headers of [{host:'elsewhere.test'},{origin:'https://untrusted.test'},{'x-forwarded-proto':'http'}]) {
    assert.equal((await call('/auth/register',{},headers)).status,403);
  }
  const created = await call('/auth/register',{name:'Organizer',email:'owner@example.test',password:randomUUID()});
  assert.equal(created.status,201);
  const [raw] = created.headers['set-cookie'];
  assert.match(raw,/; Secure/);
  assert.match(raw,/; HttpOnly/);
  assert.doesNotMatch(raw,/Domain=/i);
  const auth = {cookie:raw.split(';')[0]};
  const event = {...benchmarkEvent(8,4,7),id:randomUUID(),date:'2027-01-17'};
  assert.equal((await call('',{...event,reviews:11},auth)).status,400);
  assert.equal((await call('',event,auth)).status,201);
  const path = '/'+event.id;
  const schedule = await call(path+'/schedule',{},auth);
  assert.equal(schedule.data.schedule.visits.length,24);
  const {data} = await call(path+'/links',null,auth);
  assert.equal(data.origin,origin);
  assert.equal(data.links.length,12);
  const portal = await call('/portal',null,{authorization:'Bearer '+data.links[0].token});
  assert.equal(portal.status,200);
  const live = server.organizer.replace('http:','ws:')+'/live';
  const denied = new WebSocket(live,{origin:'https://other.test',headers:{host}});
  denied.on('error',()=>{});
  const [,refused] = await once(denied,'unexpected-response');
  assert.equal(refused.statusCode,401);
  refused.resume();
  denied.terminate();
  const socket = new WebSocket(live,{origin,headers:{host}});
  try {
    await once(socket,'open');
    const updated = once(socket,'message');
    socket.send(portal.headers['x-live-topic']);
    assert.equal((await updated)[0].toString(),'refresh');
  } finally { socket.terminate(); }
  assert.equal((await call('/auth/logout',{},auth)).status,204);
  assert.equal((await call('',null,auth)).status,401);
});
