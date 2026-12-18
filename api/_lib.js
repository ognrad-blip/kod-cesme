// Zajedničke stvari za serverske funkcije portala (rade na Vercelu, ključevi su u Vercel podešavanjima).
const { createClient } = require('@supabase/supabase-js');

const URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const ANON = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
const PHONE_DOMAIN = 'telefon.kodcesme.com';   // nalozi bez mejla: <broj>@telefon.kodcesme.com (na ovu adresu se nikad ne šalje pošta)

const admin = () => createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

// 065 4245 6634 -> 381654245663 ; +381 65... -> 381 65...
function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '381' + d.slice(1);
  else if (!d.startsWith('381') && d.length >= 8 && d.length <= 9 && d[0] === '6') d = '381' + d;
  return d.length >= 10 && d.length <= 15 ? d : '';
}
const phoneEmail = d => `${d}@${PHONE_DOMAIN}`;

const crypto = require('crypto');
const LINK_DAYS = 30;          // lični link važi 30 dana i može da se iskoristi jednom
const MAX_FAILS = 5;           // posle 5 pogrešnih PIN-ova nalog čeka novi link

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const randomPassword = () => crypto.randomBytes(24).toString('base64url');   // prava lozinka naloga; niko je ne zna, prijava ide PIN-om
// PIN: zaposleni i administratori firmi 4 cifre; nalozi restorana (vide sve firme) 6 cifara kad sledeći put dobiju lični link.
const validPin = (p, n) => new RegExp('^\\d{' + (n || 4) + '}$').test(String(p || ''));
const loginPin = p => /^\d{4,6}$/.test(String(p || ''));   // pri prijavi: stari PIN restorana od 4 cifre važi dok se ne zameni
// Prvi dan isporuke kome rok za izmenu još nije prošao, po vremenu u Srbiji (isto pravilo kao order_open u bazi).
function firstOpenDay(cutoffHour) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Belgrade' }));
  now.setDate(now.getDate() + (now.getHours() < cutoffHour ? 1 : 2));
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}
function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');
}
function checkPin(pin, stored) {
  const [salt, h] = String(stored || '').split(':');
  if (!salt || !h) return false;
  const a = crypto.scryptSync(String(pin), salt, 32), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// Novi lični link za osobu; stari neiskorišćeni linkovi prestaju da važe.
async function newLink(sb, userId) {
  const token = crypto.randomBytes(18).toString('base64url');
  await sb.from('access_links').delete().eq('user_id', userId).is('used_at', null);
  const { error } = await sb.from('access_links').insert({ token_hash: sha(token), user_id: userId, expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString() });
  if (error) throw error;
  return token;
}
// ---- Propusnice za bazu: server ih sam potpisuje (HS256, tajna projekta), bez Supabase Auth servisa ----
const JWT_SECRET = process.env.SUPABASE_JWT_SECRET;
const ACCESS_SECONDS = 3600;
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function signJwt(userId) {
  const now = Math.floor(Date.now() / 1000), exp = now + ACCESS_SECONDS;
  const head = b64({ alg: 'HS256', typ: 'JWT' }), pay = b64({ iss: 'kod-cesme-portal', aud: 'authenticated', role: 'authenticated', sub: userId, iat: now, exp });
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(head + '.' + pay).digest('base64url');
  return { access_token: head + '.' + pay + '.' + sig, expires_at: exp };
}
function verifyJwt(token) {
  const [h, p, sig] = String(token || '').split('.');
  if (!h || !p || !sig || !JWT_SECRET) return null;
  const good = crypto.createHmac('sha256', JWT_SECRET).update(h + '.' + p).digest();
  const got = Buffer.from(sig, 'base64url');
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
  try { const c = JSON.parse(Buffer.from(p, 'base64url').toString()); return c.exp > Date.now() / 1000 && c.role === 'authenticated' ? c.sub : null; } catch (e) { return null; }
}
// Nova prijava na uređaju: dugotrajan ključ uređaja + prva propusnica.
async function openDevice(sb, userId) {
  const device = crypto.randomBytes(32).toString('base64url');
  const { error } = await sb.from('devices').insert({ token_hash: sha(device), user_id: userId });
  if (error) throw error;
  return Object.assign({ device }, signJwt(userId));
}
// Ključ uređaja -> nova propusnica (dok je nalog aktivan).
async function refreshDevice(sb, device) {
  const { data: d } = await sb.from('devices').select('user_id').eq('token_hash', sha(device)).maybeSingle();
  if (!d) return null;
  const { data: p } = await sb.from('profiles').select('active').eq('id', d.user_id).maybeSingle();
  if (!p || !p.active) return null;
  sb.from('devices').update({ last_used: new Date().toISOString() }).eq('token_hash', sha(device)).then(() => {}, () => {});
  return signJwt(d.user_id);
}
const closeDevices = (sb, userId) => sb.from('devices').delete().eq('user_id', userId);

// ---- Ograničenje pogrešnih prijava po mreži (tabela login_tries, db/005) ----
// Najviše TRY_MAX pogrešnih pokušaja sa jedne adrese u TRY_MINUTES minuta. Čuva se samo otisak adrese.
// Ako tabela još ne postoji (db/005 nije pokrenut), ograničenje se preskače; brojač po nalogu radi i bez nje.
const TRY_MAX = 20, TRY_MINUTES = 15;
function ipKey(req) {
  const h = (req && req.headers) || {};
  const ip = String(h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || '').trim();
  return ip ? sha('ip:' + ip) : '';
}
async function tooManyTries(sb, key) {
  if (!key) return false;
  const since = new Date(Date.now() - TRY_MINUTES * 6e4).toISOString();
  const { count, error } = await sb.from('login_tries').select('ip_hash', { count: 'exact', head: true }).eq('ip_hash', key).gte('at', since);
  return !error && (count || 0) >= TRY_MAX;
}
async function noteTry(sb, key) {
  if (!key) return;
  try {
    await sb.from('login_tries').insert({ ip_hash: key });
    await sb.from('login_tries').delete().lt('at', new Date(Date.now() - 864e5).toISOString());   // stariji od jednog dana više ne trebaju
  } catch (e) { }
}

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// Ko poziva: proverava propusnicu iz pregledača i vraća profil.
async function caller(req, sb) {
  const h = req.headers.authorization || '';
  const id = verifyJwt(h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!id) return null;
  const { data: p } = await sb.from('profiles').select('*').eq('id', id).eq('active', true).maybeSingle();
  return p || null;
}

function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

const clean = (s, n) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, n);

module.exports = { URL, SERVICE, ANON, admin, normPhone, phoneEmail, send, caller, body, clean, sha, randomPassword, validPin, loginPin, firstOpenDay, hashPin, checkPin, newLink, openDevice, refreshDevice, closeDevices, ipKey, tooManyTries, noteTry, MAX_FAILS, LINK_DAYS, TRY_MINUTES };
