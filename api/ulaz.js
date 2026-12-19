// Prijava PIN-om.
//  GET  ?t=<token iz ličnog linka>     -> { name, firm }
//  POST { t, pin }                     -> postavlja PIN (prvi ulaz ili novi link)  -> { device, access_token, expires_at }
//  POST { phone, pin }                 -> obična prijava                            -> isto
//  POST { device }                     -> nova propusnica za već prijavljen uređaj  -> { access_token, expires_at }
//  POST { device, logout: true }       -> odjava ovog uređaja
// Uređaj ostaje prijavljen dok se osoba ne odjavi, ne dobije novi link ili joj se nalog ne ugasi.
const { admin, normPhone, send, body, clean, sha, validPin, loginPin, hashPin, checkPin, openDevice, refreshDevice, closeDevices, ipKey, tooManyTries, noteTry, MAX_FAILS, TRY_MINUTES } = require('./_lib');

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
    if (b.device) {
      if (b.logout) { await sb.from('devices').delete().eq('token_hash', sha(String(b.device))); return send(res, 200, { ok: true }); }
      const s = await refreshDevice(sb, String(b.device));
      return s ? send(res, 200, s) : send(res, 401, { error: 'Prijavite se ponovo.' });
    }
    if (b.t) {
      const r = await linkRow(sb, clean(b.t, 64));
      if (!r) return send(res, 404, { error: BAD_LINK });
      const staff = !r.p.firm_id;
      if (!validPin(b.pin, staff ? 6 : 4)) return send(res, 400, { error: staff ? 'PIN za nalog restorana ima tačno 6 cifara.' : 'PIN ima tačno 4 cifre.' });
      await sb.from('pins').upsert({ user_id: r.p.id, pin_hash: hashPin(b.pin), fails: 0, updated_at: new Date().toISOString() });
      await sb.from('profiles').update({ pin_set: true }).eq('id', r.p.id);
      await sb.from('access_links').update({ used_at: new Date().toISOString() }).eq('token_hash', r.l.token_hash);
      await closeDevices(sb, r.p.id);   // novi PIN odjavljuje sve stare uređaje
      return send(res, 200, await openDevice(sb, r.p.id));
    }

    if (!loginPin(b.pin)) return send(res, 400, { error: 'PIN ima 4 cifre (nalog restorana 6).' });
    const phone = normPhone(b.phone);
    const WRONG = 'Pogrešan broj telefona ili PIN.';
    const LOCKED = 'PIN je zaključan posle 5 pogrešnih pokušaja. Zamolite administratora firme da vam pošalje novi link.';
    if (!phone) return send(res, 400, { error: 'Upišite broj mobilnog, npr. 065 123 4567.' });
    const net = ipKey(req);
    if (await tooManyTries(sb, net)) return send(res, 429, { error: `Previše pogrešnih pokušaja sa ove mreže. Sačekajte ${TRY_MINUTES} minuta pa probajte ponovo.` });
    const { data: p } = await sb.from('profiles').select('id,active').eq('phone', phone).maybeSingle();
    if (!p) { await noteTry(sb, net); return send(res, 401, { error: WRONG }); }
    if (!p.active) return send(res, 403, { error: 'Ovaj nalog je ugašen. Javite se administratoru firme.' });
    const { data: pin } = await sb.from('pins').select('*').eq('user_id', p.id).maybeSingle();
    if (!pin) return send(res, 401, { error: 'Još niste izabrali PIN. Otvorite lični link koji vam je poslao administrator firme.' });
    if (pin.fails >= MAX_FAILS) return send(res, 423, { error: LOCKED });
    // Pokušaj se upisuje PRE provere PIN-a, i to samo ako brojač u međuvremenu niko nije promenio.
    // Kad više pokušaja stigne u istom trenutku, upis uspe samo jednom od njih, a ostali se odbijaju bez provere.
    // Tako niko ne može da isproba više od 5 PIN-ova, ma koliko zahteva poslao odjednom.
    const { data: took, error: e1 } = await sb.from('pins').update({ fails: pin.fails + 1 }).eq('user_id', p.id).eq('fails', pin.fails).select('user_id');
    if (e1) throw e1;
    if (!took || !took.length) return send(res, 429, { error: 'Stiglo je više pokušaja u istom trenutku. Sačekajte par sekundi pa probajte ponovo.' });
    if (!checkPin(b.pin, pin.pin_hash)) {
      await noteTry(sb, net);
      const left = MAX_FAILS - (pin.fails + 1);
      return send(res, 401, { error: left <= 0 ? LOCKED : WRONG + ` Ostalo pokušaja: ${left}.` });
    }
    await sb.from('pins').update({ fails: 0 }).eq('user_id', p.id);
    return send(res, 200, await openDevice(sb, p.id));
  } catch (e) {
    return send(res, 500, { error: 'Greška na serveru: ' + e.message });
  }
};
