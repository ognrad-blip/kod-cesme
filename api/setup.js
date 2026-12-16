// Jednokratno podešavanje baze: pravi tabele (db/*.sql koje još nisu pokrenute) i prvi nalog restorana.
// Radi samo uz tajni kod iz Vercel promenljive SETUP_CODE (posle podešavanja promenljivu treba obrisati).
//  GET ili POST { code, phone?, name? }  -> pokreće nove db/*.sql; ako restoran još nema nalog, pravi ga i vraća lični link
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { admin, send, body, clean, normPhone, phoneEmail, randomPassword, newLink } = require('./_lib');

module.exports = async (req, res) => {
  const b = req.method === 'POST' ? body(req) : (req.query || {});
  if (!process.env.SETUP_CODE || b.code !== process.env.SETUP_CODE) return send(res, 403, { error: 'Pogrešan kod.' });
  const conn = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
  const out = { applied: [] };
  const db = new Client({ connectionString: conn.replace(/[?&]sslmode=[^&]*/g, ''), ssl: { rejectUnauthorized: false } });
  try {
    await db.connect();
    await db.query('create table if not exists public.portal_migrations (name text primary key, at timestamptz default now())');
    await db.query('alter table public.portal_migrations enable row level security');
    const dir = path.join(process.cwd(), 'db');
    const files = fs.readdirSync(dir).filter(f => /^\d+_.*\.sql$/.test(f)).sort();
    const done = new Set((await db.query('select name from public.portal_migrations')).rows.map(r => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      await db.query('begin');
      try {
        await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await db.query('insert into public.portal_migrations(name) values ($1)', [f]);
        await db.query('commit');
        out.applied.push(f);
      } catch (e) { await db.query('rollback'); throw new Error(f + ': ' + e.message); }
    }
    await db.query("notify pgrst, 'reload schema'");
  } catch (e) {
    return send(res, 500, { error: e.message, ...out });
  } finally { await db.end().catch(() => {}); }

  const phone = normPhone(b.phone);
  if (phone) {
    const sb = admin();
    const { data: has } = await sb.from('profiles').select('id').eq('role', 'restaurant').limit(1);
    if (has && has.length) out.restaurant = 'već postoji';
    else {
      const { data: u, error } = await sb.auth.admin.createUser({ email: phoneEmail(phone), password: randomPassword(), email_confirm: true });
      if (error) return send(res, 400, { error: error.message, ...out });
      const { error: e2 } = await sb.from('profiles').insert({ id: u.user.id, role: 'restaurant', full_name: clean(b.name, 80) || 'Restoran Kod Česme', phone });
      if (e2) return send(res, 400, { error: e2.message, ...out });
      out.restaurant = 'napravljen';
      out.link = '/portal#ulaz/' + await newLink(sb, u.user.id);
    }
  }
  // Dodatni nalog restorana za probe (npr. simulacija klijenta) i otključavanje PIN-a; oba traže isti tajni kod.
  const sb2 = admin();
  const extra = normPhone(b.staff_phone);
  if (extra) {
    const { data: dup } = await sb2.from('profiles').select('id').eq('phone', extra).maybeSingle();
    let id = dup && dup.id;
    if (!id) {
      const { data: u, error } = await sb2.auth.admin.createUser({ email: phoneEmail(extra), password: randomPassword(), email_confirm: true });
      if (error) return send(res, 400, { error: error.message, ...out });
      id = u.user.id;
      const { error: e2 } = await sb2.from('profiles').insert({ id, role: 'restaurant', full_name: clean(b.staff_name, 80) || 'Proba restoran', phone: extra });
      if (e2) return send(res, 400, { error: e2.message, ...out });
    }
    out.staff_link = '/portal#ulaz/' + await newLink(sb2, id);
  }
  const unlock = normPhone(b.unlock);
  if (unlock) {
    const { data: p } = await sb2.from('profiles').select('id').eq('phone', unlock).maybeSingle();
    if (p) { await sb2.from('pins').update({ fails: 0 }).eq('user_id', p.id); out.unlocked = true; }
  }
  send(res, 200, out);
};
