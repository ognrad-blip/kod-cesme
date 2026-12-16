// Zaposleni se sam prijavljuje preko zajedničkog linka svoje firme (/portal#poziv/<kod>) i bira PIN.
//  GET  ?kod=...                              -> { firm }
//  POST { kod, full_name, phone, pin }        -> { code }  (pregledač ga menja za sesiju)
const { admin, normPhone, phoneEmail, send, body, clean, randomPassword, validPin, hashPin, sessionCode } = require('./_lib');

module.exports = async (req, res) => {
  const sb = admin();
  const b = req.method === 'POST' ? body(req) : (req.query || {});
  const kod = clean(b.kod, 64);
  const { data: f } = kod ? await sb.from('firms').select('id,name,active,invite_open').eq('invite_token', kod).maybeSingle() : { data: null };
  if (!f || !f.active || !f.invite_open) return send(res, 404, { error: 'Link za prijavu nije važeći. Zatražite novi od administratora firme.' });
  if (req.method === 'GET') return send(res, 200, { firm: f.name });
  if (req.method !== 'POST') return send(res, 405, { error: 'Nepodržano.' });

  const full_name = clean(b.full_name, 80);
  const phone = normPhone(b.phone);
  if (full_name.length < 3 || !/\s/.test(full_name)) return send(res, 400, { error: 'Upišite ime i prezime.' });
  if (!phone) return send(res, 400, { error: 'Broj telefona nije ispravan. Primer: 065 123 4567' });
  if (!validPin(b.pin)) return send(res, 400, { error: 'PIN ima tačno 4 cifre.' });
  const { data: dup } = await sb.from('profiles').select('id').eq('phone', phone).maybeSingle();
  if (dup) return send(res, 409, { error: 'Ovaj broj već ima nalog. Prijavite se brojem i PIN-om, ili zamolite administratora za novi link.' });

  try {
    const { data: u, error } = await sb.auth.admin.createUser({ email: phoneEmail(phone), password: randomPassword(), email_confirm: true, user_metadata: { full_name } });
    if (error) return send(res, 400, { error: /already/i.test(error.message) ? 'Ovaj broj već ima nalog.' : error.message });
    const { error: e2 } = await sb.from('profiles').insert({ id: u.user.id, firm_id: f.id, role: 'employee', full_name, phone });
    if (e2) { await sb.auth.admin.deleteUser(u.user.id); return send(res, 400, { error: e2.message }); }
    await sb.from('pins').insert({ user_id: u.user.id, pin_hash: hashPin(b.pin) });
    await sb.from('profiles').update({ pin_set: true }).eq('id', u.user.id);
    send(res, 200, { code: await sessionCode(sb, u.user.email) });
  } catch (e) { send(res, 500, { error: 'Greška na serveru: ' + e.message }); }
};
