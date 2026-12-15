import express from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const work = {N:32768,r:8,p:3,maxmem:64*1024*1024};
const duration = 7*24*60*60*1000;
const cookie = 'thirdpass_session';
const digest = value => createHash('sha256').update(value).digest('hex');

function sessionKey(req) {
  const value = /(?:^|;\s*)thirdpass_session=([a-f0-9]{64})(?:;|$)/.exec(req.get('cookie') || '');
  return value && digest(value[1]);
}

async function passwordHash(password) {
  const salt = randomBytes(16);
  const hash = await derive(password,salt,64,work);
  return ['scrypt-v1',salt.toString('hex'),hash.toString('hex')].join('$');
}

async function matches(password, stored) {
  const [,salt,hash] = stored?.split('$') ?? [];
  const candidate = await derive(password,salt ? Buffer.from(salt,'hex') : randomBytes(16),64,work);
  return Boolean(hash) && timingSafeEqual(candidate,Buffer.from(hash,'hex'));
}

export function organizerAuth(pool) {
  const router = express.Router();
  const attempts = new Map();
  const options = req => ({path:'/api/events',httpOnly:true,sameSite:'strict',secure:req.secure});
  function throttle(req,res,next) {
    const now = Date.now();
    for (const [ip,bucket] of attempts) if (bucket.until <= now) attempts.delete(ip);
    const bucket = attempts.get(req.ip) ?? {count:0,until:now+60000};
    attempts.set(req.ip,bucket);
    if (++bucket.count > 15) return res.status(429).json({error:'Too many attempts. Wait a minute and try again.'});
    next();
  }

  router.post(['/auth/register','/auth/login'],throttle,express.json({limit:'8kb'}),async (req,res)=>{
    const creating = req.path.toLowerCase().replace(/\/$/,'') === '/auth/register';
    const email = typeof req.body?.email==='string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body?.name==='string' ? req.body.name.trim() : '';
    const password = req.body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
        typeof password!=='string' || password.length<12 || password.length>128 || !password.trim() ||
        (creating && (!name || name.length>80))) {
      return res.status(400).json({error:'Enter a valid email and a password of 12–128 characters. Registration also requires a name.'});
    }
    let user;
    if (creating) {
      const hash = await passwordHash(password);
      const result = await pool.query(`INSERT INTO organizers(name,email,password_hash)
        VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id,name,email`,[name,email,hash]);
      if (!result.rowCount) return res.status(409).json({error:'This email is already registered. Sign in instead.'});
      user = result.rows[0];
    } else {
      const {rows:[account]} = await pool.query('SELECT id,name,email,password_hash FROM organizers WHERE email=$1',[email]);
      if (!await matches(password,account?.password_hash)) return res.status(401).json({error:'Email or password is incorrect.'});
      user = {id:account.id,name:account.name,email:account.email};
    }
    const token = randomBytes(32).toString('hex');
    await pool.query('DELETE FROM organizer_sessions WHERE token_hash=$1 OR expires_at <= now()',[sessionKey(req)]);
    await pool.query('INSERT INTO organizer_sessions(token_hash,organizer_id,expires_at) VALUES ($1,$2,$3)',
      [digest(token),user.id,new Date(Date.now()+duration)]);
    res.cookie(cookie,token,{...options(req),maxAge:duration});
    res.status(creating ? 201 : 200).json({user});
  });
  router.post('/auth/logout',async (req,res)=>{
    await pool.query('DELETE FROM organizer_sessions WHERE token_hash=$1',[sessionKey(req)]);
    res.clearCookie(cookie,options(req)).sendStatus(204);
  });
  router.use(async (req,res,next)=>{
    const key = sessionKey(req);
    const user = key && (await pool.query(`SELECT o.id,o.name,o.email FROM organizer_sessions s
      JOIN organizers o ON s.organizer_id=o.id WHERE s.token_hash=$1 AND s.expires_at>now()`,[key])).rows[0];
    if (!user) return res.status(401).json({error:'Sign in to access your events.'});
    req.organizer = user;
    next();
  });
  router.get('/auth/session',(req,res)=>res.json({user:req.organizer}));
  return router;
}
