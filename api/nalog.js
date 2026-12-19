// Pravljenje i održavanje naloga: administrator firme za svoje ljude, restoran za sve.
//  create      { full_name, phone, role?, firm_id? }  -> { id, token }   (token ide u lični link /portal#ulaz/<token>)
//  link        { person_id }                         -> { token }        (novi lični link; otključava zaključan PIN)
//  deactivate  { person_id }                         -> nalog ugašen; brišu se obroci za dane kojima rok još nije prošao
//  activate    { person_id }
//  delete      { person_id }   samo restoran, samo ugašen nalog: briše lične podatke, obroci ostaju u obračunu
const { admin, normPhone, phoneEmail, send, caller, body, clean, randomPassword, newLink, closeDevices, firstOpenDay } = require('./_lib');
const crypto = require('crypto');
const GONE_NAME = 'Obrisan nalog';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Samo POST.' });
  const sb = admin();
  const me = await caller(req, sb);
  if (!me || (me.role !== 'admin' && me.role !== 'restaurant')) return send(res, 403, { error: 'Nemate pravo na ovu radnju.' });
  const b = body(req);
  const canTouch = p => p && (me.role === 'restaurant' || (p.firm_id === me.firm_id && p.role !== 'restaurant'));

  try {
    if (b.action === 'create') {
      const full_name = clean(b.full_name, 80);
      if (full_name.length < 2) return send(res, 400, { error: 'Upišite ime i prezime.' });
      const role = me.role === 'restaurant' ? (['restaurant', 'admin', 'employee'].includes(b.role) ? b.role : 'employee') : (b.role === 'admin' ? 'admin' : 'employee');
      const firm_id = role === 'restaurant' ? null : (me.role === 'restaurant' ? b.firm_id : me.firm_id);
      if (role !== 'restaurant' && !firm_id) return send(res, 400, { error: 'Izaberite firmu.' });
      const phone = normPhone(b.phone);
      if (!phone) return send(res, 400, { error: 'Broj telefona nije ispravan. Primer: 065 123 4567' });
      const { data: dup } = await sb.from('profiles').select('id').eq('phone', phone).maybeSingle();
      if (dup) return send(res, 409, { error: 'Ovaj broj telefona već ima nalog.' });
      const { data: u, error } = await sb.auth.admin.createUser({ email: phoneEmail(phone), password: randomPassword(), email_confirm: true, user_metadata: { full_name } });
      if (error) return send(res, 400, { error: /already/i.test(error.message) ? 'Ovaj broj telefona već ima nalog.' : error.message });
      const { error: e2 } = await sb.from('profiles').insert({ id: u.user.id, firm_id, role, full_name, phone });
      if (e2) { await sb.auth.admin.deleteUser(u.user.id); return send(res, 400, { error: e2.message }); }
      return send(res, 200, { id: u.user.id, token: await newLink(sb, u.user.id) });
    }

    const { data: p } = await sb.from('profiles').select('*').eq('id', b.person_id || '').maybeSingle();
    if (!canTouch(p)) return send(res, 404, { error: 'Osoba nije pronađena.' });

    if (b.action === 'link') {
      if (!p.phone) return send(res, 400, { error: 'Ova osoba se prijavljuje mejlom.' });
      await sb.from('pins').update({ fails: 0 }).eq('user_id', p.id);
      return send(res, 200, { token: await newLink(sb, p.id) });
    }
    if (b.action === 'deactivate') {
      if (p.id === me.id) return send(res, 400, { error: 'Ne možete ugasiti sopstveni nalog.' });
      await sb.from('profiles').update({ active: false }).eq('id', p.id);
      await sb.auth.admin.updateUserById(p.id, { ban_duration: '876000h' });
      await sb.from('access_links').delete().eq('user_id', p.id);
      await closeDevices(sb, p.id);
      // Obroci kojima je rok prošao ostaju: kuhinja već računa na njih. Dan se određuje po vremenu u Srbiji, ne po UTC.
      const { data: s } = await sb.from('settings').select('order_cutoff_hour').maybeSingle();
      await sb.from('orders').delete().eq('employee_id', p.id).gte('day', firstOpenDay(s && s.order_cutoff_hour != null ? s.order_cutoff_hour : 10));
      return send(res, 200, { ok: true });
    }
    if (b.action === 'delete') {   // samo restoran, samo ugašen nalog: brišu se lični podaci, a obroci ostaju u obračunu
      if (me.role !== 'restaurant' || p.active || p.id === me.id) return send(res, 400, { error: 'Prvo ugasite nalog, pa ga onda obrišite.' });
      // Nalog ostaje kao prazna ljuska da bi stari obroci i dalje imali kome da pripadaju; broj telefona se oslobađa.
      const { error } = await sb.auth.admin.updateUserById(p.id, { email: phoneEmail('obrisan-' + crypto.randomUUID()), email_confirm: true, user_metadata: { full_name: null }, ban_duration: '876000h' });
      if (error) return send(res, 400, { error: error.message });
      const { error: e2 } = await sb.from('profiles').update({ full_name: GONE_NAME, phone: null, email: null, allergens: [], allergy_note: null, allergy_done: false, pin_set: false, active: false }).eq('id', p.id);
      if (e2) return send(res, 400, { error: e2.message });
      await sb.from('pins').delete().eq('user_id', p.id);
      await sb.from('access_links').delete().eq('user_id', p.id);
      await closeDevices(sb, p.id);
      await sb.from('orders').update({ note: null }).eq('employee_id', p.id);   // napomene uz obroke mogu da sadrže lične podatke
      return send(res, 200, { ok: true });
    }
    if (b.action === 'activate') {
      if (!p.phone && !p.email) return send(res, 400, { error: 'Ovaj nalog je obrisan i ne može da se vrati. Napravite novi.' });
      await sb.from('profiles').update({ active: true }).eq('id', p.id);
      await sb.auth.admin.updateUserById(p.id, { ban_duration: 'none' });
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: 'Nepoznata radnja.' });
  } catch (e) {
    return send(res, 500, { error: 'Greška na serveru: ' + e.message });
  }
};
