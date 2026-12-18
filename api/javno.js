// Javni podaci za sajt (bez prijave): obaveštenje u traci na vrhu i, ako je restoran to uključio, meni ove nedelje bez cena.
// Čita se ključem servera, a vraća samo ono što je i inače javno. Dok db/008 nije pokrenut, vraća prazno.
//  GET -> { notice: "..." | null, menu: [{ day, dishes: [{ name, description, tags }] }] | null }
const { admin, send } = require('./_lib');

const belgradeDay = add => {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Belgrade' }));
  d.setDate(d.getDate() + (add || 0));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

module.exports = async (req, res) => {
  const out = { notice: null, menu: null };
  try {
    const sb = admin(), today = belgradeDay(0);
    const { data: s, error } = await sb.from('settings').select('notice,notice_until,public_menu').maybeSingle();
    if (!error && s) {
      if (s.notice && (!s.notice_until || s.notice_until >= today)) out.notice = String(s.notice).slice(0, 200);
      if (s.public_menu) {
        const [{ data: dishes }, { data: closed }] = await Promise.all([
          sb.from('dishes').select('day,name,description,tags,sort,created_at').gte('day', today).lte('day', belgradeDay(6)).order('day').order('sort').order('created_at'),
          sb.from('closed_days').select('day').gte('day', today).lte('day', belgradeDay(6))
        ]);
        const off = new Set((closed || []).map(x => x.day)), days = {};
        (dishes || []).forEach(d => { if (!off.has(d.day)) (days[d.day] = days[d.day] || []).push({ name: d.name, description: d.description || '', tags: d.tags || [] }); });
        const menu = Object.keys(days).sort().map(day => ({ day, dishes: days[day] }));
        if (menu.length) out.menu = menu;
      }
    }
  } catch (e) { }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(out));
};
