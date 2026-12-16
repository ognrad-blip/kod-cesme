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
const validPin = p => /^\d{4}$/.test(String(p || ''));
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
// Pravi sesiju bez slanja mejla: server dobija jednokratni kod, pregledač ga menja za prijavu.
async function sessionCode(sb, email) {
  const { data, error } = await sb.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  return data.properties.hashed_token;
}

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// Ko poziva: proverava token iz pregledača i vraća profil.
async function caller(req, sb) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: p } = await sb.from('profiles').select('*').eq('id', data.user.id).eq('active', true).maybeSingle();
  return p || null;
}

function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

const clean = (s, n) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, n);

module.exports = { URL, SERVICE, ANON, admin, normPhone, phoneEmail, send, caller, body, clean, sha, randomPassword, validPin, hashPin, checkPin, newLink, sessionCode, MAX_FAILS, LINK_DAYS };
