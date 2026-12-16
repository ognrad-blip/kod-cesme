// Prijava PIN-om.
//  GET  ?t=<token iz ličnog linka>     -> { name, firm }
//  POST { t, pin }                     -> postavlja PIN (prvi ulaz ili novi link)  -> { code }
//  POST { phone, pin }                 -> obična prijava                            -> { code }
// "code" pregledač menja za sesiju (supabase.auth.verifyOtp); sesija traje dok se osoba ne odjavi.
const { admin, normPhone, send, body, clean, sha, validPin, hashPin, checkPin, sessionCode, MAX_FAILS } = require('./_lib');

async function linkRow(sb, t) {
  if (!t) return null;
  const { data: l } = await sb.from('access_links').select('*').eq('token_hash', sha(t)).maybeSingle();
  if (!l || l.used_at || new Date(l.expires_at) < new Date()) return null;
  const { data: p } = await sb.from('profiles').select('id,full_name,firm_id,active').eq('id', l.user_id).maybeSingle();
  if (!p || !p.active) return null;
  return { l, p };
}

module.exports = async (req, res) => {
  const sb = admin();
  const BAD_LINK = 'Ovaj link je već iskorišćen ili je istekao. Zatražite novi od administratora firme.';
  try {
    if (req.method === 'GET') {
      const r = await linkRow(sb, clean((req.query || {}).t, 64));
      if (!r) return send(res, 404, { error: BAD_LINK });
      const { data: f } = r.p.firm_id ? await sb.from('firms').select('name').eq('id', r.p.firm_id).maybeSingle() : { data: null };
      return send(res, 200, { name: r.p.full_name, firm: f ? f.name : 'Restoran Kod Česme', staff: !r.p.firm_id });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Nepodržano.' });
    const b = body(req);
    if (!validPin(b.pin)) return send(res, 400, { error: 'PIN ima tačno 4 cifre.' });

    if (b.t) {
      const r = await linkRow(sb, clean(b.t, 64));
      if (!r) return send(res, 404, { error: BAD_LINK });
      await sb.from('pins').upsert({ user_id: r.p.id, pin_hash: hashPin(b.pin), fails: 0, updated_at: new Date().toISOString() });
      await sb.from('profiles').update({ pin_set: true }).eq('id', r.p.id);
      await sb.from('access_links').update({ used_at: new Date().toISOString() }).eq('token_hash', r.l.token_hash);
      const { data: u } = await sb.auth.admin.getUserById(r.p.id);
      return send(res, 200, { code: await sessionCode(sb, u.user.email) });
    }

    const phone = normPhone(b.phone);
    const WRONG = 'Pogrešan broj telefona ili PIN.';
    if (!phone) return send(res, 400, { error: 'Upišite broj mobilnog, npr. 065 123 4567.' });
    const { data: p } = await sb.from('profiles').select('id,active').eq('phone', phone).maybeSingle();
    if (!p) return send(res, 401, { error: WRONG });
    if (!p.active) return send(res, 403, { error: 'Ovaj nalog je ugašen. Javite se administratoru firme.' });
    const { data: pin } = await sb.from('pins').select('*').eq('user_id', p.id).maybeSingle();
    if (!pin) return send(res, 401, { error: 'Još niste izabrali PIN. Otvorite lični link koji vam je poslao administrator firme.' });
    if (pin.fails >= MAX_FAILS) return send(res, 423, { error: 'PIN je zaključan posle 5 pogrešnih pokušaja. Zamolite administratora firme da vam pošalje novi link.' });
    if (!checkPin(b.pin, pin.pin_hash)) {
      const fails = pin.fails + 1;
      await sb.from('pins').update({ fails }).eq('user_id', p.id);
      return send(res, 401, { error: fails >= MAX_FAILS ? 'PIN je zaključan posle 5 pogrešnih pokušaja. Zamolite administratora firme da vam pošalje novi link.' : WRONG + ` Ostalo pokušaja: ${MAX_FAILS - fails}.` });
    }
    if (pin.fails) await sb.from('pins').update({ fails: 0 }).eq('user_id', p.id);
    const { data: u } = await sb.auth.admin.getUserById(p.id);
    return send(res, 200, { code: await sessionCode(sb, u.user.email) });
  } catch (e) {
    return send(res, 500, { error: 'Greška na serveru: ' + e.message });
  }
};
