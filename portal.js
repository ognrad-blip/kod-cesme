/* Kod Česme: portal za porudžbine firmi (/portal).
   Podaci su u Supabase bazi; pravila (rokovi, ko šta sme) proverava baza, ovde je samo prikaz.
   Uloge: restoran (kuhinja, meni, firme, obračun), administrator firme, zaposleni. */
(function () {
  'use strict';
  const P = document.getElementById('portal');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Math.round(n).toLocaleString('sr-Latn-RS');
  const rsd = n => num(n) + ' RSD';
  const DAYS = ['Nedelja', 'Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota'];
  const DSHORT = ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'];
  const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const longDate = s => { const d = fromIso(s); return DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]; };
  const shortDate = s => { const d = fromIso(s); return d.getDate() + '. ' + MONTHS[d.getMonth()].slice(0, 3) + '.'; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Sat u Srbiji, bez obzira na podešavanje uređaja
  const bgNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Belgrade' }));
  const todayIso = () => iso(bgNow());
  const PHONE_DOMAIN = 'telefon.kodcesme.com';
  const PORTAL_URL = location.origin + '/portal';

  const ALLERGENS = [
    ['gluten', 'Gluten'], ['mleko', 'Mleko i laktoza'], ['jaja', 'Jaja'], ['orasasti', 'Orašasti plodovi'], ['kikiriki', 'Kikiriki'],
    ['riba', 'Riba'], ['rakovi', 'Rakovi'], ['mekusci', 'Mekušci'], ['soja', 'Soja'], ['celer', 'Celer'], ['slacica', 'Slačica'],
    ['susam', 'Susam'], ['sulfiti', 'Sulfiti'], ['lupina', 'Lupina'], ['svinjetina', 'Ne jede svinjetinu'], ['vege', 'Vegetarijanac']
  ];
  const AL = Object.fromEntries(ALLERGENS);
  const TAGS = [['posno', 'Posno'], ['rec', 'Preporuka']];
  /* Alergeni jela: 14 zakonskih + dve oznake zbog ishrane (svinjetina, meso). */
  const DISH_AL = [
    ['gluten', 'Gluten (pšenica, raž, ječam, ovas)'], ['mleko', 'Mleko i laktoza'], ['jaja', 'Jaja'], ['orasasti', 'Orašasti plodovi (orah, lešnik, badem)'], ['kikiriki', 'Kikiriki'],
    ['riba', 'Riba'], ['rakovi', 'Rakovi'], ['mekusci', 'Mekušci'], ['soja', 'Soja'], ['celer', 'Celer'], ['slacica', 'Slačica (senf)'],
    ['susam', 'Susam'], ['sulfiti', 'Sulfiti'], ['lupina', 'Lupina'], ['svinjetina', 'Svinjetina'], ['meso', 'Meso (junetina, piletina i drugo)']
  ];
  const DAL = { gluten: 'gluten', mleko: 'mleko', jaja: 'jaja', orasasti: 'orašasti plodovi', kikiriki: 'kikiriki', riba: 'riba', rakovi: 'rakovi', mekusci: 'mekušci', soja: 'soja', celer: 'celer', slacica: 'slačica', susam: 'susam', sulfiti: 'sulfiti', lupina: 'lupina', svinjetina: 'svinjetina', meso: 'meso' };
  const DIET = ['svinjetina', 'meso'];
  // Šta u jelu smeta ovoj osobi: { hard: sadrži, soft: može sadržati tragove }
  function clash(p, dish) {
    const mine = new Set((p && p.allergens) || []), out = { hard: [], soft: [] };
    if (!dish || !mine.size) return out;
    const hit = k => mine.has(k) || (k === 'svinjetina' && mine.has('vege')) || (mine.has('vege') && ['meso', 'riba', 'rakovi', 'mekusci'].includes(k));
    (dish.allergens || []).forEach(k => { if (hit(k)) out.hard.push(DAL[k] || k); });
    (dish.traces || []).forEach(k => { if (hit(k) && !DIET.includes(k)) out.soft.push(DAL[k] || k); });
    return out;
  }
  const clashText = c => [c.hard.length ? 'sadrži: ' + c.hard.join(', ') : '', c.soft.length ? 'mogući tragovi: ' + c.soft.join(', ') : ''].filter(Boolean).join(' · ');
  // Red ispod jela: šta sadrži (za sve koji biraju)
  function dishAl(x) {
    if (!x.allergens_set) return '<span class="dal none">Alergeni za ovo jelo još nisu upisani. Ako imate alergiju, pitajte restoran.</span>';
    const a = (x.allergens || []).filter(k => !DIET.includes(k)).map(k => DAL[k] || k), t = (x.traces || []).map(k => DAL[k] || k);
    return `<span class="dal">${a.length ? 'Alergeni: <b>' + esc(a.join(', ')) + '</b>' : 'Bez alergena sa spiska'}${t.length ? ' · mogući tragovi: ' + esc(t.join(', ')) : ''}</span>${x.ingredients ? `<span class="dal ing">Sastojci: ${esc(x.ingredients)}</span>` : ''}`;
  }

  function normPhone(s) {
    let d = String(s || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0')) d = '381' + d.slice(1);
    else if (!d.startsWith('381') && d.length >= 8 && d.length <= 9 && d[0] === '6') d = '381' + d;
    return d.length >= 10 && d.length <= 15 ? d : '';
  }
  const showPhone = d => d ? (d.startsWith('381') ? '0' + d.slice(3, 5) + ' ' + d.slice(5) : d) : '';

  /* ---------- stanje ---------- */
  let sb = null, me = null, firm = null, settings = null;
  const st = { tab: null, day: null, week: 0, month: null, msg: null, err: null, cred: null, open: {}, busy: false };
  let D = { dishes: [], orders: [], deliveries: [], people: [], firms: [], status: [], cancels: [], closed: {}, taken: {} };
  let pollTimer = null;

  const say = (msg, err) => { st.msg = err ? null : msg; st.err = err ? msg : null; };
  const rpcErr = e => (e && e.message ? e.message.replace(/^.*?: /, '') : 'Nešto nije u redu. Pokušajte ponovo.');

  /* ---------- prijava na uređaju ----------
     Posle PIN-a uređaj čuva svoj ključ; njime od servera dobija kratkotrajnu propusnicu za bazu i sam je obnavlja. */
  const SKEY = 'kc-uredjaj';
  let sess = null;
  try { sess = JSON.parse(localStorage.getItem(SKEY)); } catch (e) { }
  const keep = s => { sess = s; try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) { } };
  const userId = () => { try { return JSON.parse(atob(sess.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; } };
  let renewing = null;
  async function token() {
    if (!sess) return null;
    if (sess.access_token && sess.expires_at - 90 > Date.now() / 1000) return sess.access_token;
    if (!renewing) renewing = (async () => {
      try {
        const r = await fetch('/api/ulaz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: sess.device }) });
        if (r.status === 401) { keep(null); return; }
        if (r.ok) { const j = await r.json(); keep(Object.assign({}, sess, j)); }
      } catch (e) { }
    })().finally(() => { renewing = null; });
    await renewing;
    return sess ? sess.access_token : null;
  }

  async function api(path, payload) {
    const tk = await token();
    const r = await fetch('/api/' + path, {
      method: payload ? 'POST' : 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tk ? { Authorization: 'Bearer ' + tk } : {}),
      body: payload ? JSON.stringify(payload) : undefined
    });
    let j = {};
    try { j = await r.json(); } catch (e) { }
    if (!r.ok) throw new Error(j.error || 'Server ne odgovara. Pokušajte ponovo.');
    return j;
  }

  // Supabase vraća najviše 1000 redova odjednom; ovo skuplja sve.
  async function all(make) {
    let out = [], from = 0;
    for (; ;) {
      const { data, error } = await make().range(from, from + 999);
      if (error) throw error;
      out = out.concat(data);
      if (data.length < 1000) return out;
      from += 1000;
    }
  }

  /* ---------- rokovi (isto pravilo kao u bazi) ---------- */
  const deadline = (day, hour) => { const d = addDays(fromIso(day), -1); d.setHours(hour, 0, 0, 0); return d; };
  const orderOpen = day => bgNow() < deadline(day, settings.order_cutoff_hour);
  const slotOpen = day => bgNow() < deadline(day, settings.slot_cutoff_hour);
  const deadlineText = (day, hour) => { const d = deadline(day, hour); return DAYS[d.getDay()].toLowerCase() + ' ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' u ' + hour + 'h'; };

  /* ---------- učitavanje ---------- */
  function range() {
    const t = todayIso();
    return [t, iso(addDays(fromIso(t), 13))];
  }
  async function loadCore() {
    const [a, b] = range();
    const qs = [
      sb.from('settings').select('*').single(),
      all(() => sb.from('dishes').select('*').gte('day', a).lte('day', b).order('day').order('sort').order('created_at')),
      all(() => sb.from('orders').select('*').gte('day', a).lte('day', b)),
      all(() => sb.from('deliveries').select('*').gte('day', a).lte('day', b))
    ];
    if (me.role !== 'employee') qs.push(all(() => sb.from('profiles').select('*').order('full_name')));
    qs.push(me.role === 'restaurant' ? all(() => sb.from('firms').select('*').order('name'))
      : me.role === 'admin' ? all(() => sb.from('firms').select(FIRM_COLS).order('name')) : myFirmInfo());
    if (me.role === 'restaurant') qs.push(sb.from('firm_private').select('firm_id,note'));
    // Statusi porudžbina (db/006). Dok tabele ne postoje, portal radi kao ranije, bez statusa.
    const stq = Promise.all([sb.from('day_status').select('*').gte('day', a).lte('day', b),
      me.role === 'employee' ? Promise.resolve({ data: [] }) : sb.from('order_cancels').select('*').gte('day', a).lte('day', b)]);
    // Dodaci iz db/008 (neradni dani, ograničenje porcija). Dok 008 nije pokrenut, portal radi bez njih.
    const xq = Promise.all([sb.from('closed_days').select('day,note').gte('day', a).lte('day', b), sb.rpc('dish_taken', { p_from: a, p_to: b })]);
    const [r, [sr, cr], [cd, tk]] = await Promise.all([Promise.all(qs), stq, xq]);
    st.statusOn = !sr.error;
    st.v8 = !cd.error;
    D.closed = Object.fromEntries((cd.data || []).map(x => [x.day, x.note || '']));
    D.taken = Object.fromEntries((tk.data || []).map(x => [x.dish_id, Number(x.taken)]));
    D.status = sr.data || []; D.cancels = cr.error ? [] : cr.data || [];
    if (r[0].error) throw r[0].error;
    settings = r[0].data;
    D.dishes = r[1]; D.orders = r[2]; D.deliveries = r[3];
    D.people = me.role !== 'employee' ? r[4] : [me];
    if (me.role === 'restaurant') {
      // Napomene o firmama su u posebnoj tabeli koju vidi samo restoran (db/005). Dok ona ne postoji, čitaju se iz stare kolone.
      const n = r.pop();
      st.notesTable = !n.error;
      D.notes = st.notesTable ? Object.fromEntries((n.data || []).map(x => [x.firm_id, x.note])) : null;
    }
    D.firms = r[r.length - 1];
    if (me.firm_id) firm = D.firms.find(f => f.id === me.firm_id) || null;
  }
  async function reload() { await loadCore(); render(); }
  // Administrator firme čita samo kolone koje mu trebaju; napomena restorana o firmi nije među njima.
  const FIRM_COLS = 'id,name,address,contact,mode,payment,discount_pct,payment_days,default_slot,invite_token,invite_open,active';
  // Zaposleni ne čita red firme: dobija samo naziv, ko poručuje i uobičajeni termin.
  async function myFirmInfo() {
    const r = await sb.rpc('my_firm_info');
    if (!r.error) return r.data || [];
    const old = await sb.from('firms').select('id,name,mode,active,default_slot');   // dok db/005 nije pokrenut
    if (old.error) throw old.error;
    return old.data || [];
  }
  const firmNote = f => (f && f.id ? (D.notes ? D.notes[f.id] : f.note) : '') || '';
  // Nalog kome su obrisani lični podaci: ostaje samo zbog starih obroka u obračunu i ne prikazuje se u spiskovima.
  const gone = p => !p.active && !p.phone && !p.email;

  const dayList = () => {
    let days = [...new Set(D.dishes.map(d => d.day))].sort();
    if (me.role === 'restaurant') {
      const t = todayIso();
      if (!days.includes(t)) days.unshift(t);
    } else days = days.filter(d => !(d in D.closed) || D.orders.some(o => o.day === d));   // neradan dan se ne nudi; ostaje vidljiv samo ako je već nešto poručeno
    return days;
  };
  const dishesOf = day => D.dishes.filter(d => d.day === day);
  const dishById = id => D.dishes.find(d => d.id === id);
  const personById = id => D.people.find(p => p.id === id);
  const firmById = id => D.firms.find(f => f.id === id);
  const myFirmPeople = fid => D.people.filter(p => p.firm_id === fid && p.active && p.approved !== false && p.role !== 'restaurant');
  const pendingOf = fid => D.people.filter(p => p.firm_id === fid && p.active && p.approved === false);
  const prijave = n => n === 1 ? 'nova prijava čeka' : n < 5 ? 'nove prijave čekaju' : 'novih prijava čeka';
  const personOrder = (pid, day) => D.orders.find(o => o.employee_id === pid && o.day === day);
  const bulkQty = (fid, day, dish) => { const o = D.orders.find(o => !o.employee_id && o.firm_id === fid && o.day === day && o.dish_id === dish); return o ? o.qty : 0; };
  const firmOrders = (fid, day) => D.orders.filter(o => o.firm_id === fid && o.day === day);
  const obr = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'obrok' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'obroka' : 'obroka');
  const sumQty = os => os.reduce((a, o) => a + o.qty, 0);
  const sumAmt = (os, f) => os.reduce((a, o) => a + o.qty * o.price, 0) * (1 - ((f && f.discount_pct) || 0) / 100);
  const slotOf = (fid, day) => { const x = D.deliveries.find(d => d.firm_id === fid && d.day === day); const f = firmById(fid); return x ? x.slot : (f && f.default_slot) || ''; };
  const algText = p => [...(p.allergens || []).map(a => AL[a] || a), p.allergy_note].filter(Boolean).join(', ');
  const algBadge = p => { const t = algText(p); return t ? `<span class="al" title="Alergeni i napomene">${esc(t)}</span>` : ''; };
  const tagHtml = t => (t || []).map(x => x === 'posno' ? '<span class="tag">Posno</span>' : x === 'rec' ? '<span class="tag rec">Preporuka</span>' : '').join('');
  // Koliko je porcija ostalo (null = jelo nema ograničenje). own = porcije koje već drži onaj ko bira.
  const leftOf = (x, own) => x.max_qty == null ? null : Math.max(0, x.max_qty - (D.taken[x.id] || 0) + (own || 0));
  const leftTxt = n => n == null ? '' : n <= 0 ? '<span class="tag out">Rasprodato</span>' : n <= 5 ? `<span class="tag few">Ostalo još ${n}</span>` : '';
  const dt = ts => ts ? new Date(ts).toLocaleString('sr-Latn-RS', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Belgrade' }) : '';
  // Naknadno učitavanje dela strane: kad stigne, strana se crta ponovo, a poruka sa vrha ostaje.
  function later(p, fail) { const fl = [st.msg, st.err]; p.then(() => { st.msg = fl[0]; st.err = fl[1]; render(); }, e => { fail(e); render(); }); }

  /* ---------- status porudžbine (po firmi i danu) ---------- */
  const STEPS = [['poslata', 'Poslata'], ['prihvacena', 'Prihvaćena'], ['priprema', 'U pripremi'], ['naputu', 'Na putu'], ['dostavljena', 'Dostavljena']];
  const STL = Object.assign(Object.fromEntries(STEPS), { otkazana: 'Otkazana', problem: 'Problem' });
  const hm = ts => ts ? new Date(ts).toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Belgrade' }) : '';
  const cancelsOf = (fid, day) => D.cancels.filter(c => c.firm_id === fid && c.day === day && !(c.employee_id && personOrder(c.employee_id, day)));
  function dayStat(fid, day) {
    const s = D.status.find(x => x.firm_id === fid && x.day === day) || {};
    const has = firmOrders(fid, day).length > 0, accepted = s.accepted_at || !orderOpen(day);
    let k = null, at = null;
    if (!has) k = cancelsOf(fid, day).length ? 'otkazana' : null;
    else if (s.delivered_at) { k = 'dostavljena'; at = s.delivered_at; }
    else if (s.sent_at) { k = 'naputu'; at = s.sent_at; }
    else if (s.prep_at || (accepted && day <= todayIso())) { k = 'priprema'; at = s.prep_at; }
    else if (accepted) { k = 'prihvacena'; at = s.accepted_at || null; }
    else k = 'poslata';
    return { k, at, s, problem: s.problem && !s.resolved_at ? s : null, manual: !!(s.accepted_at || s.prep_at || s.sent_at || s.delivered_at) };
  }
  const stPill = (k, at) => k ? `<span class="st st-${k}">${STL[k]}${at ? ' · ' + hm(at) : ''}</span>` : '';
  function stepper(x) {
    const i = STEPS.findIndex(s => s[0] === x.k);
    return `<ol class="steps" aria-label="Status porudžbine">${STEPS.map(([k, t], j) => `<li data-n="${j + 1}" class="${j < i ? 'done' : j === i ? 'now' : ''}"${j === i ? ' aria-current="step"' : ''}><span>${t}</span>${j === i && x.at ? `<small>${hm(x.at)}</small>` : ''}</li>`).join('')}</ol>`;
  }
  const problemLine = x => x.problem ? `<p class="st-problem"><b>Problem</b> · ${esc(x.problem.problem)} <span>(${esc(x.problem.problem_by || '')}, ${hm(x.problem.problem_at)})</span></p>` : '';
  const NEXT = { poslata: ['accept', 'Prihvati'], prihvacena: ['prep', 'U pripremu'], priprema: ['sent', 'Na put'], naputu: ['delivered', 'Dostavljeno'] };

  /* ---------- okvir ---------- */
  function shell(inner, tabs) {
    const who = me ? `${esc(me.full_name)}${firm ? ' · ' + esc(firm.name) : me.role === 'restaurant' ? ' · restoran' : ''}` : '';
    return `<header class="p-top on-dark"><div class="wrap">
      <a class="brand" href="/"><img src="/img/logo-96.webp" width="40" height="40" alt=""> Kod Česme <span class="p-sub">· portal za firme</span></a>
      ${me ? `<span class="who">${who}</span><button class="btn btn-ghost btn-sm" data-act="logout">Odjava</button>` : `<a class="btn btn-ghost btn-sm" href="/">Nazad na sajt</a>`}
    </div>
    ${tabs ? `<nav class="p-tabs wrap" aria-label="Delovi portala">${tabs.map(([k, t]) => `<button data-tab="${k}" aria-current="${st.tab === k ? 'page' : 'false'}">${t}</button>`).join('')}</nav>` : ''}
    </header>
    ${st.msg || st.err ? `<div class="p-flash ${st.err ? 'err' : ''}" role="${st.err ? 'alert' : 'status'}"><div class="wrap">${esc(st.err || st.msg)}</div></div>` : ''}
    ${inner}`;
  }
  const main = (inner, narrow) => `<main class="p-main" id="sadrzaj"><div class="wrap"${narrow ? ' style="max-width:820px"' : ''}>${inner}</div></main>`;

  function weekStrip(days, info) {
    if (!days.length) return '';
    if (!days.includes(st.day)) st.day = days.find(d => me.role === 'restaurant' || orderOpen(d)) || days[0];
    const t = todayIso();
    return `<div class="week" role="group" aria-label="Dani isporuke">${days.map(ds => {
      const d = fromIso(ds), i = info(ds);
      return `<button class="day" data-day="${ds}" aria-pressed="${ds === st.day}">
        <span class="dn">${ds === t ? 'Danas' : DSHORT[d.getDay()]}</span>
        <span class="dd">${shortDate(ds)}</span>
        <span class="ds"><i class="dot ${i.cls || ''}"></i>${i.text}</span></button>`;
    }).join('')}</div>`;
  }
  const lockPill = (day, hour, openTxt) => bgNow() < deadline(day, hour)
    ? `<span class="pill">${openTxt || 'Otvoreno do'}: ${deadlineText(day, hour)}</span>`
    : `<span class="pill lock">Zaključano</span>`;

  /* ---------- prijava ---------- */
  function loginView() {
    return shell(`<div class="login">
      <h1>Prijava za <em>firme</em></h1>
      <p class="lead">Upišite broj mobilnog telefona i PIN koji ste izabrali kad ste prvi put otvorili lični link.</p>
      <form class="p-form" id="loginForm" autocomplete="on">
        <label>Broj mobilnog telefona<input name="phone" type="tel" autocomplete="tel" required placeholder="065 123 4567"></label>
        <label>PIN<input name="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="current-password" required placeholder="••••"></label>
        <button class="btn btn-navy" type="submit">Prijavi se</button>
        <p class="note">Zaboravili ste PIN? Zamolite administratora firme da vam pošalje novi lični link.</p>
      </form>
      <p class="note" style="margin-top:28px">Vaša firma još ne poručuje kod nas? <a href="/ketering">Pogledajte ponudu za firme</a>.</p>
    </div>`);
  }

  async function registerView(kod) {
    let firmName = null, err = null;
    try { firmName = (await api('registracija?kod=' + encodeURIComponent(kod))).firm; } catch (e) { err = e.message; }
    P.innerHTML = shell(`<div class="login">
      <h1>Prijava zaposlenih</h1>
      ${err ? `<p class="lead">${esc(err)}</p>` : `<p class="lead">Pravite nalog za poručivanje ručka u firmi <b>${esc(firmName)}</b>${/\.$/.test(firmName) ? '' : '.'} Kad administrator firme potvrdi da ste njihov zaposleni, birate obroke 7 dana unapred.</p>
      <form class="p-form" id="regForm">
        <label>Ime i prezime<input name="full_name" autocomplete="name" required></label>
        <label>Broj mobilnog telefona<input name="phone" type="tel" autocomplete="tel" required placeholder="065 123 4567"></label>
        <label>Izaberite PIN od 4 cifre<input name="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="new-password" required placeholder="••••"></label>
        <p class="note">PIN vam treba samo ako se odjavite ili promenite telefon. Inače ostajete prijavljeni.</p>
        <input type="hidden" name="kod" value="${esc(kod)}">
        <button class="btn btn-navy" type="submit">Napravi nalog</button>
      </form>`}
    </div>`);
  }

  // Lični link: /portal#ulaz/<token>  ->  izbor PIN-a i prijava
  async function pinView(t) {
    let info = null, err = null;
    try { info = await api('ulaz?t=' + encodeURIComponent(t)); } catch (e) { err = e.message; }
    const n = info && info.staff ? 6 : 4, dots = '•'.repeat(n);   // nalog restorana vidi sve firme, pa ima duži PIN
    P.innerHTML = shell(`<div class="login">
      ${err ? `<h1>Link ne važi</h1><p class="lead">${esc(err)}</p><p style="margin-top:20px"><a class="btn btn-navy" href="/portal">Prijava brojem i PIN-om</a></p>`
      : `<h1>Zdravo, ${esc(info.name.split(' ')[0])}!</h1>
      <p class="lead">${info.staff ? 'Ovo je ulaz u portal restorana: kuhinja, meni, firme i obračun.' : `Ovde poručujete ručak iz restorana Kod Česme za firmu <b>${esc(info.firm)}</b>${/\.$/.test(info.firm) ? '' : '.'}`} Izaberite PIN od ${n === 6 ? '6 cifara' : '4 cifre'} i to je sve: ostajete prijavljeni na ovom uređaju.</p>
      <form class="p-form" id="pinForm" data-len="${n}">
        <label>Novi PIN (${n === 6 ? '6 cifara' : '4 cifre'})<input name="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]{${n}}" maxlength="${n}" autocomplete="new-password" required placeholder="${dots}"></label>
        <label>Ponovite PIN<input name="pin2" class="pin" type="password" inputmode="numeric" pattern="[0-9]{${n}}" maxlength="${n}" autocomplete="new-password" required placeholder="${dots}"></label>
        <input type="hidden" name="t" value="${esc(t)}">
        <button class="btn btn-navy" type="submit">Sačuvaj PIN i uđi</button>
        <p class="note">Ako se nekad odjavite, prijavljujete se brojem telefona i ovim PIN-om.</p>
      </form>`}</div>`);
  }
  function enterWith(r) {
    keep({ device: r.device, access_token: r.access_token, expires_at: r.expires_at });
    history.replaceState(null, '', '/portal');
    return start();
  }
  function formErr(f, msg) {
    const p = $('.p-form-err', f) || f.appendChild(Object.assign(document.createElement('p'), { className: 'warnmsg p-form-err' }));
    p.setAttribute('role', 'alert'); p.textContent = msg;
    const b = $('button[type=submit]', f); if (b) { b.disabled = false; b.textContent = b.dataset.txt || b.textContent; }
  }

  /* ---------- alergeni (forma se koristi na više mesta) ---------- */
  function allergyForm(p, id, title) {
    const has = new Set(p.allergens || []);
    return `<form class="p-form alg-form" id="${id}" data-person="${p.id}">
      ${title ? `<h2 style="font-size:1.4rem">${title}</h2>` : ''}
      <fieldset class="alg"><legend>Označite šta ne sme da bude u obroku</legend>
      ${ALLERGENS.map(([k, t]) => `<label><input type="checkbox" name="a" value="${k}" ${has.has(k) ? 'checked' : ''}> ${t}</label>`).join('')}
      </fieldset>
      <label>Ostalo što kuvar treba da zna<input name="note" maxlength="300" value="${esc(p.allergy_note || '')}" placeholder="npr. celijakija, bez ljutog"></label>
      <p class="note">${p.id === me.id ? 'Ove podatke čuvamo samo da bi kuhinja pripremila vaš obrok. Vide ih kuhinja restorana i administrator vaše firme. Kad sačuvate, pristajete na to; možete ih izmeniti ili obrisati kad god hoćete. <a href="/privatnost" target="_blank" rel="noopener">Privatnost</a>' : 'Upisujte samo ono što vam je ta osoba sama rekla. Podatke vide kuhinja restorana i administrator firme.'}</p>
      <div class="row-btns"><button class="btn btn-navy btn-sm" type="submit">Sačuvaj</button>
      ${p.allergy_done ? '' : '<button class="btn btn-line btn-sm" type="button" data-act="no-allergy" data-person="' + p.id + '">Nemam alergije</button>'}</div>
    </form>`;
  }

  function passwordForm() {
    return `<div class="p-form"><h2 style="font-size:1.3rem">PIN</h2><p class="note">Ostajete prijavljeni na ovom uređaju dok se ne odjavite. Za novi PIN zamolite ${me.role === 'employee' ? 'administratora firme' : 'restoran ili drugog administratora'} da vam pošalje novi lični link; tada se odjavljuju svi vaši stari uređaji.</p></div>`;
  }

  /* ---------- ZAPOSLENI ---------- */
  function employeeView() {
    if (!me.allergy_done) return shell(main(`<div class="panel">${allergyForm(me, 'algForm', 'Pre prvog poručivanja: alergije i intolerancije')}
      <p class="note" style="margin-top:12px">Ovo vidi samo kuhinja i administrator vaše firme, da bi vaša porcija bila spremljena kako treba. Možete da promenite kad god hoćete.</p></div>`, true));
    const tabs = [['obroci', 'Moji obroci'], ['ocene', 'Oceni obrok'], ['podaci', 'Moji podaci']];
    if (!st.tab) st.tab = 'obroci';
    if (st.tab === 'ocene') return shell(main(rateView(), true), tabs);
    if (st.tab === 'podaci') return shell(main(`<div class="p-head"><div><h1>Moji podaci</h1><p>${esc(me.full_name)} · ${esc(showPhone(me.phone))}</p></div></div>
      <div class="panel">${allergyForm(me, 'algForm', 'Alergije i intolerancije')}</div><div class="panel">${passwordForm()}</div>`, true), tabs);

    const days = dayList();
    const adminMode = firm && firm.mode === 'admin';
    if (!days.length) return shell(main(`<div class="p-head"><div><h1>Dobar dan, ${esc(me.full_name.split(' ')[0])}</h1></div></div><div class="panel"><p>Restoran još nije objavio meni za naredne dane. Svratite malo kasnije.</p></div>`, true), tabs);
    const strip = weekStrip(days, ds => { const o = personOrder(me.id, ds); return o ? { text: 'Izabrano' } : orderOpen(ds) ? { cls: 'none', text: 'Izaberite' } : { cls: 'lock', text: 'Bez obroka' }; });
    const day = st.day, open = orderOpen(day), o = personOrder(me.id, day), pend = me.approved === false, dis = !open || adminMode || pend;
    const canRepeat = !adminMode && !pend && days.some(d => orderOpen(d) && !personOrder(me.id, d));
    return shell(main(`<div class="p-head"><div><h1>Dobar dan, ${esc(me.full_name.split(' ')[0])}</h1>
      <p>${adminMode ? 'U vašoj firmi obroke poručuje administrator. Ovde vidite šta je izabrano za vas.' : 'Izaberite ručak za svaki dan. Izbor menjate do ' + settings.order_cutoff_hour + 'h dan pre isporuke.'}</p></div>
      ${canRepeat ? '<div class="controls"><button class="btn btn-line btn-sm" data-act="repeat-week">Ponovi izbor od prošle nedelje</button></div>' : ''}</div>
      ${pend ? '<p class="newbar" role="status">Administrator vaše firme još nije odobrio vaš nalog. Meni već vidite, a poručivanje se otključava čim vas odobri.</p>' : ''}
      ${strip}
      <div class="panel">
        <div class="panel-head"><h2>${longDate(day)}</h2>${lockPill(day, settings.order_cutoff_hour)}</div>
        ${st.statusOn && o ? (x => stepper(x) + problemLine(x))(dayStat(me.firm_id, day)) : ''}
        <div class="choice" role="radiogroup" aria-label="Jelo za ${longDate(day)}">
          ${dishesOf(day).map(x => { const mine = !!o && o.dish_id === x.id, left = leftOf(x, mine ? 1 : 0), c = clash(me, x);
            return `<label><input type="radio" name="pick" value="${x.id}" ${mine ? 'checked' : ''} ${dis || left === 0 ? 'disabled' : ''}><span class="n">${esc(x.name)}${tagHtml(x.tags)}${leftTxt(left)}</span><span class="p">${rsd(x.price)}</span>${x.description ? `<span class="d">${esc(x.description)}</span>` : ''}<span class="d">${dishAl(x)}</span>${c.hard.length || c.soft.length ? `<span class="d clash ${c.hard.length ? '' : 'soft'}">${c.hard.length ? 'Nije za vas' : 'Oprez'} · ${esc(clashText(c))}</span>` : ''}</label>`; }).join('')}
          <label><input type="radio" name="pick" value="" ${!o ? 'checked' : ''} ${dis ? 'disabled' : ''}><span class="n">Bez obroka ovog dana</span><span class="p"></span></label>
        </div>
        <label class="p-note">Napomena za kuhinju (samo za ovaj dan)
          <input id="myNote" maxlength="160" value="${esc(o ? o.note || '' : '')}" placeholder="npr. manje soli" ${dis || !o ? 'disabled' : ''}></label>
        ${o && clash(me, dishById(o.dish_id)).hard.length ? `<p class="warnmsg" role="alert">Izabrali ste jelo koje ${esc(clashText({ hard: clash(me, dishById(o.dish_id)).hard, soft: [] }))}. To je na vašem spisku alergena. Izaberite drugo jelo ili u napomeni napišite šta da kuhinja izostavi.</p>` : ''}
        ${algText(me) ? `<p class="note" style="margin-top:10px">Kuhinja zna za vaše alergene: <b>${esc(algText(me))}</b>. <button class="linkbtn plain" data-tab="podaci">Izmeni</button></p>` : ''}
      </div>`, true), tabs);
  }

  /* ---------- ADMINISTRATOR FIRME ---------- */
  function adminView() {
    const pn = firm ? pendingOf(firm.id).length : 0;
    const tabs = [['porudzbina', 'Porudžbina'], ['ljudi', 'Zaposleni' + (pn ? ' (' + pn + ')' : '')], ['obracun', 'Obračun'], ['ocene', 'Oceni obrok'], ['podesavanja', 'Podešavanja']];
    if (!st.tab) st.tab = 'porudzbina';
    if (st.tab === 'ocene') return shell(main(rateView(), true), tabs);
    if (!firm) return shell(main('<div class="panel"><p>Vaš nalog nije vezan ni za jednu firmu. Javite se restoranu.</p></div>'));
    if (st.tab === 'ljudi') return shell(main(peopleBlock(firm, true)), tabs);
    if (st.tab === 'obracun') return shell(main(firmBilling(firm)), tabs);
    if (st.tab === 'podesavanja') return shell(main(adminSettings(), true), tabs);
    return shell(main(adminOrder()), tabs);
  }

  function adminOrder() {
    const days = dayList(), people = myFirmPeople(firm.id), self = firm.mode === 'self';
    const head = `<div class="p-head"><div><h1>${esc(firm.name)}</h1><p>${self ? 'Svako bira za sebe. Vi vidite sve izbore, možete da izaberete umesto nekoga i da dodate obroke za goste.' : 'Vi poručujete za sve: upišite količine ili izaberite jelo za svakog.'} Jelo se menja do ${settings.order_cutoff_hour}h, a termin dostave do ${settings.slot_cutoff_hour}h dan pre.</p></div>
      <div class="controls"><div class="seg" role="group" aria-label="Ko poručuje"><button data-mode="self" aria-pressed="${self}">Svako bira za sebe</button><button data-mode="admin" aria-pressed="${!self}">Ja poručujem za sve</button></div></div></div>`;
    if (!days.length) return head + '<div class="panel"><p>Restoran još nije objavio meni za naredne dane.</p></div>';
    const strip = weekStrip(days, ds => { const n = sumQty(firmOrders(firm.id, ds)); return { cls: n ? '' : orderOpen(ds) ? 'none' : 'lock', text: n ? obr(n) : orderOpen(ds) ? 'Nije poručeno' : 'Bez porudžbine' }; });
    const day = st.day, open = orderOpen(day), sOpen = slotOpen(day), m = dishesOf(day), os = firmOrders(firm.id, day);
    const missing = people.filter(p => !personOrder(p.id, day)).length;
    const slot = slotOf(firm.id, day), pn = pendingOf(firm.id).length;
    const lazy = people.filter(p => !personOrder(p.id, day)).map(p => p.full_name);
    const remind = `Podsetnik: za ${longDate(day).toLowerCase()} još nije izabran ručak iz restorana Kod Česme${lazy.length && lazy.length <= 15 ? ' (' + lazy.join(', ') + ')' : ''}. Rok je ${deadlineText(day, settings.order_cutoff_hour)}. ${PORTAL_URL}`;
    return head + (pn ? `<p class="newbar">${pn} ${prijave(pn)} vaše odobrenje <button class="btn btn-navy btn-sm" data-tab="ljudi">Pogledaj</button></p>` : '') + strip + `<div class="panel">
      <div class="panel-head"><h2>${longDate(day)}</h2>${lockPill(day, settings.order_cutoff_hour)}</div>
      ${st.statusOn && os.length ? adminStatus(day) : ''}
      <div class="slot-row"><label for="slot">Termin dostave</label>
        <select id="slot" ${sOpen ? '' : 'disabled'}><option value="">Izaberite</option>${settings.slots.map(s => `<option ${s === slot ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <span class="note">${sOpen ? 'menja se do ' + deadlineText(day, settings.slot_cutoff_hour) : 'zaključano'}</span></div>
      <h3 class="h-sub">Jela${self ? ' · broj izbora zaposlenih i dodatni obroci za goste' : ' · količine'}</h3>
      <ul class="rows">${m.map(x => {
        const pc = os.filter(o => o.employee_id && o.dish_id === x.id).length, q = bulkQty(firm.id, day, x.id);
        return `<li><div><span class="n">${esc(x.name)}${tagHtml(x.tags)}${leftTxt(leftOf(x, 0))}</span>${x.description ? `<div class="d">${esc(x.description)}</div>` : ''}<div class="d">${dishAl(x)}</div></div>
          <span class="p">${rsd(x.price)}</span>
          <div class="qty-cell"><span class="step"><button data-step="-1" data-dish="${x.id}" aria-label="Manje: ${esc(x.name)}" ${!open || q === 0 ? 'disabled' : ''}>−</button><input class="qty-in" type="number" inputmode="numeric" min="0" max="500" value="${q}" data-qty="${x.id}" aria-label="Količina bez imena: ${esc(x.name)}" ${open ? '' : 'disabled'}><button data-step="1" data-dish="${x.id}" aria-label="Više: ${esc(x.name)}" ${open ? '' : 'disabled'}>+</button></span>
          <div class="sub">${pc ? 'po imenu: ' + pc + ' · ' : ''}ukupno ${pc + q}</div></div></li>`;
      }).join('')}</ul>
      <h3 class="h-sub">Po imenu${missing && open && self ? ` · ${missing} još nije izabralo` : ''}</h3>
      ${missing && open && self ? `<div class="row-btns"><a class="btn btn-line btn-sm" href="viber://forward?text=${encodeURIComponent(remind)}">Podseti Viberom</a><button class="btn btn-line btn-sm" data-act="copy" data-text="${esc(remind)}">Kopiraj podsetnik</button></div>` : ''}
      ${people.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Ime</th><th>Jelo</th><th>Alergeni i napomena</th></tr></thead><tbody>
      ${people.map(p => { const o = personOrder(p.id, day); return `<tr><td>${esc(p.full_name)}</td>
        <td><select data-person="${p.id}" aria-label="Jelo za ${esc(p.full_name)}" ${open ? '' : 'disabled'}><option value="">Bez obroka</option>${m.map(x => { const sel = !!o && o.dish_id === x.id, out = leftOf(x, sel ? 1 : 0) === 0; return `<option value="${x.id}" ${sel ? 'selected' : ''} ${out ? 'disabled' : ''}>${esc(x.name)}${clash(p, x).hard.length ? ' (sadrži alergen!)' : ''}${out ? ' (rasprodato)' : ''}</option>`; }).join('')}</select></td>
        <td>${algBadge(p)}${o && o.note ? ` <span class="note">${esc(o.note)}</span>` : ''}${o ? (c => c.hard.length || c.soft.length ? `<div class="clash ${c.hard.length ? '' : 'soft'}">${c.hard.length ? 'Sukob' : 'Oprez'} · jelo ${esc(clashText(c))}</div>` : '')(clash(p, dishById(o.dish_id))) : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="note" style="margin-top:10px">Još nema zaposlenih. Dodajte ih u delu „Zaposleni“.</p>'}
      <div class="sum"><div><span>Ukupno za ovaj dan</span><b>${obr(sumQty(os))}</b></div><div><span>Iznos${firm.discount_pct ? ' (sa popustom ' + firm.discount_pct + '%)' : ''}</span><b>${rsd(sumAmt(os, firm))}</b></div><div><span>Dostava</span><b>${esc(slot || 'nije izabrano')}</b></div></div>
      ${logBlock(firm.id, day)}
    </div>`;
  }

  // Status dostave za administratora: koraci, potvrda prijema i prijava problema.
  function adminStatus(day) {
    const x = dayStat(firm.id, day), today = day <= todayIso(), done = x.k === 'dostavljena';
    return `<div class="st-box">${stepper(x)}
      ${done ? `<p class="note">Dostavu je potvrdio${x.s.delivered_by === 'restoran' ? ' restoran' : ': ' + esc(x.s.delivered_by || '')} u ${hm(x.s.delivered_at)}.</p>` : ''}
      ${problemLine(x)}${x.s.problem && x.s.resolved_at ? `<p class="note">Problem „${esc(x.s.problem)}“ je restoran rešio u ${hm(x.s.resolved_at)}.</p>` : ''}
      ${today ? `<div class="row-btns">${done ? '' : '<button class="btn btn-navy btn-sm" data-act="st" data-st="delivered">Ručak je stigao</button>'}
        <button class="btn btn-line btn-sm" data-act="problem-open">Prijavi problem</button></div>
        ${st.open.problem ? `<form class="p-form inline" id="problemForm"><label>Šta nije u redu?<input name="note" maxlength="300" required placeholder="npr. fali jedan gulaš"></label><button class="btn btn-navy btn-sm" type="submit">Pošalji restoranu</button></form>` : ''}`
        : '<p class="note">Prijem potvrđujete na dan isporuke.</p>'}</div>`;
  }

  function adminSettings() {
    const self = firm.mode === 'self';
    return `<div class="p-head"><div><h1>Podešavanja</h1><p>${esc(firm.name)}${firm.address ? ' · ' + esc(firm.address) : ''}</p></div></div>
    <div class="panel"><h2 style="font-size:1.3rem">Ko poručuje</h2>
      <div class="seg" role="group" aria-label="Ko poručuje" style="margin-top:12px"><button data-mode="self" aria-pressed="${self}">Svako bira za sebe</button><button data-mode="admin" aria-pressed="${!self}">Ja poručujem za sve</button></div>
      <p class="note" style="margin-top:10px">${self ? 'Zaposleni sami biraju obroke na svom telefonu. Vi i dalje možete sve da vidite i menjate.' : 'Zaposleni vide šta je za njih izabrano, ali ne mogu da menjaju.'}</p>
      <h2 style="font-size:1.3rem;margin-top:26px">Uobičajeni termin dostave</h2>
      <select id="defSlot" aria-label="Uobičajeni termin dostave" style="max-width:260px;margin-top:10px"><option value="">Izaberite</option>${settings.slots.map(s => `<option ${s === firm.default_slot ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <p class="note" style="margin-top:8px">Važi za svaki dan za koji ne izaberete drugi termin.</p>
      <h2 style="font-size:1.3rem;margin-top:26px">Plaćanje</h2>
      <p style="margin-top:8px">${payText(firm)}. Menja se u dogovoru sa restoranom.</p>
    </div>
    <div class="panel">${allergyForm(me, 'algForm', 'Moji alergeni')}</div>
    <div class="panel">${passwordForm()}</div>`;
  }

  /* Spisak ljudi jedne firme: dodavanje, nova lozinka, gašenje, link za samostalnu prijavu.
     Koristi ga i administrator firme i restoran. */
  function peopleBlock(f, isAdmin) {
    const wait = p => p.active && p.approved === false;
    const all = D.people.filter(p => p.firm_id === f.id && !gone(p)).sort((a, b) => (wait(b) - wait(a)) || (b.active - a.active) || a.full_name.localeCompare(b.full_name));
    const nw = all.filter(wait).length;
    const link = PORTAL_URL + '#poziv/' + f.invite_token;
    const cred = st.cred && st.cred.firm === f.id ? st.cred : null;
    return `${isAdmin ? `<div class="p-head"><div><h1>Zaposleni</h1><p>Svako sa spiska ima svoj nalog i bira obroke na telefonu.</p></div></div>` : ''}
    <div class="grid2">
      <div class="panel"><h2 style="font-size:1.3rem">Dodaj zaposlenog</h2>
        <p class="note">Dobijate lični link za tu osobu. Pošaljite ga Viberom; osoba ga otvori, izabere PIN od 4 cifre i ostaje prijavljena.</p>
        <form class="p-form inline" id="addPerson" data-firm="${f.id}">
          <label>Ime i prezime<input name="full_name" required autocomplete="off"></label>
          <label>Broj mobilnog<input name="phone" type="tel" required placeholder="065 123 4567" autocomplete="off"></label>
          ${!isAdmin ? `<label>Uloga<select name="role"><option value="employee">Zaposleni</option><option value="admin">Administrator firme</option></select></label>` : `<label>Uloga<select name="role"><option value="employee">Zaposleni</option><option value="admin">Još jedan administrator</option></select></label>`}
          <button class="btn btn-navy btn-sm" type="submit">Napravi nalog</button>
        </form>
        ${cred ? credCard(cred) : ''}
      </div>
      <div class="panel"><h2 style="font-size:1.3rem">Ili neka se prijave sami</h2>
        <p class="note">Pošaljite ovaj link u grupu firme. Svako upiše ime i telefon i izabere PIN, a poručuje od trenutka kad ga ovde odobrite. Tako niko sa strane ne može da se ubaci.</p>
        ${f.invite_open ? `<input class="linkbox" readonly value="${esc(link)}" aria-label="Link za prijavu zaposlenih">
        <div class="row-btns"><button class="btn btn-navy btn-sm" data-act="copy" data-text="${esc(link)}">Kopiraj link</button>
        <a class="btn btn-line btn-sm" href="viber://forward?text=${encodeURIComponent('Prijava za ručak iz restorana Kod Česme: ' + link)}">Pošalji Viberom</a></div>` : '<p style="margin-top:10px"><b>Link je isključen.</b> Niko ne može sam da se prijavi.</p>'}
        ${isAdmin ? `<div class="row-btns"><button class="linkbtn plain" data-act="invite-toggle">${f.invite_open ? 'Isključi link' : 'Uključi link'}</button>${f.invite_open ? '<button class="linkbtn plain" data-act="invite-new">Napravi novi link (stari prestaje da radi)</button>' : ''}</div>` : ''}
      </div>
    </div>
    <div class="panel"><h2 style="font-size:1.3rem">Spisak (${all.filter(p => p.active).length})</h2>
      ${nw ? `<p class="newbar">${nw} ${prijave(nw)} odobrenje. Odobrite samo ljude koje poznajete.</p>` : ''}
      ${all.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Ime</th><th>Telefon</th><th>Uloga</th><th>Alergeni</th><th>PIN</th><th class="num">Radnje</th></tr></thead><tbody>
      ${all.map(p => `<tr class="${p.active ? '' : 'off'}"><td>${esc(p.full_name)}</td><td>${esc(showPhone(p.phone) || p.email || '')}</td>
        <td>${p.role === 'admin' ? 'Administrator' : 'Zaposleni'}${p.active ? '' : ' · ugašen'}${wait(p) ? ' · <b class="pend">čeka odobrenje</b>' : ''}</td>
        <td>${p.allergy_done ? (algBadge(p) || '<span class="note">nema</span>') : '<span class="note">nije popunio</span>'}</td>
        <td>${pinState(p)}</td>
        <td class="num nowrap">${wait(p) ? `<button class="btn btn-navy btn-sm" data-act="approve" data-person="${p.id}">Odobri</button><button class="linkbtn" data-act="reject" data-person="${p.id}">Odbij</button>` : p.active ? `<button class="linkbtn plain" data-act="alg-edit" data-person="${p.id}">Alergeni</button>${p.phone ? `<button class="linkbtn plain" data-act="relink" data-person="${p.id}">Novi link</button>` : ''}${p.id !== me.id ? `<button class="linkbtn" data-act="deactivate" data-person="${p.id}">Ugasi</button>` : ''}` : `<button class="linkbtn plain" data-act="activate" data-person="${p.id}">Vrati</button>${me.role === 'restaurant' ? `<button class="linkbtn" data-act="delete" data-person="${p.id}">Obriši zauvek</button>` : ''}`}</td></tr>
        ${st.open['alg-' + p.id] ? `<tr><td colspan="6">${allergyForm(p, 'algForm-' + p.id, '')}</td></tr>` : ''}`).join('')}
      </tbody></table></div>` : '<p class="note" style="margin-top:8px">Još nema nikoga.</p>'}
    </div>`;
  }

  function credCard(c) {
    const link = PORTAL_URL + '#ulaz/' + c.token;
    const text = `Zdravo ${c.name.split(' ')[0]}! Ovo je tvoj lični link za poručivanje ručka iz restorana Kod Česme. Otvori ga, izaberi PIN od 4 cifre i to je to: ${link}`;
    return `<div class="cred" role="status"><b>Lični link za: ${esc(c.name)}</b>
      <input class="linkbox" readonly value="${esc(link)}" aria-label="Lični link">
      <p class="note">Važi 30 dana i radi samo jednom. Ne šaljite ga nikom drugom.</p>
      <div class="row-btns"><a class="btn btn-navy btn-sm" href="viber://forward?text=${encodeURIComponent(text)}">Pošalji Viberom</a>
      <a class="btn btn-line btn-sm" href="sms:+${c.phone}?&body=${encodeURIComponent(text)}">Pošalji SMS</a>
      <button class="btn btn-line btn-sm" data-act="copy" data-text="${esc(text)}">Kopiraj poruku</button></div></div>`;
  }
  const pinState = p => !p.phone ? '<span class="note">mejl</span>' : p.pin_set ? 'aktivan' : '<span class="note">čeka da otvori link</span>';

  const payText = f => f.payment === 'preplata' ? 'Preplata unapred' + (f.discount_pct ? ', popust ' + f.discount_pct + '%' : '') : 'Mesečna faktura, standardne cene' + (f.payment_days ? ', valuta ' + f.payment_days + ' dana' : '');
  // Faktura se izdaje prvog dana narednog meseca; rok plaćanja je toliko dana posle.
  const dueText = f => { if (f.payment !== 'faktura') return ''; const [y, m] = st.month.split('-').map(Number); const inv = new Date(y, m, 1), due = addDays(inv, f.payment_days || 0); return `Faktura: ${inv.getDate()}. ${MONTHS[inv.getMonth()]} ${inv.getFullYear()}. · plaća se do ${due.getDate()}. ${MONTHS[due.getMonth()]} ${due.getFullYear()}.`; };

  /* ---------- obračun ---------- */
  function monthPick() {
    if (!st.month) st.month = todayIso().slice(0, 7);
    const opts = [];
    const t = fromIso(todayIso());
    for (let i = -1; i <= 11; i++) { const d = new Date(t.getFullYear(), t.getMonth() - i, 1); const k = iso(d).slice(0, 7); opts.push(`<option value="${k}" ${k === st.month ? 'selected' : ''}>${cap(MONTHS[d.getMonth()])} ${d.getFullYear()}.</option>`); }
    return `<select id="monthSel" aria-label="Mesec" style="width:auto">${opts.join('')}</select>`;
  }
  let monthCache = { key: null, orders: [] };
  async function loadMonth() {
    if (!st.month) st.month = todayIso().slice(0, 7);
    const k = st.month + (me.role === 'restaurant' ? '' : firm.id);
    const [y, m] = st.month.split('-').map(Number);
    const a = st.month + '-01', b = iso(new Date(y, m, 0));
    const orders = await all(() => sb.from('orders').select('firm_id,employee_id,day,dish_id,qty,price').gte('day', a).lte('day', b).order('day'));
    const ids = [...new Set(orders.map(o => o.dish_id))].filter(id => !dishById(id));
    let extra = [];
    for (let i = 0; i < ids.length; i += 150) {
      const { data } = await sb.from('dishes').select('*').in('id', ids.slice(i, i + 150));
      extra = extra.concat(data || []);
    }
    const lk = await sb.from('month_locks').select('*').eq('month', a);   // db/008; dok tabela ne postoji, nema zaključanih meseci
    monthCache = { key: k, orders, dishes: extra, locks: lk.error ? [] : lk.data || [] };
  }
  const monthPast = () => st.month < todayIso().slice(0, 7);
  const dishNm = id => { const d = dishById(id) || (monthCache.dishes || []).find(x => x.id === id); return d ? d.name : '?'; };
  const whoNm = id => id ? ((personById(id) || {}).full_name || 'Obrisan nalog') : 'Bez imena (količine i gosti)';
  const monthWait = what => { if (st.loadErr) return `<p>${what} nije mogao da se učita.</p>`; later(loadMonth(), e => { st.loadErr = 1; say(rpcErr(e), true); }); return '<p>Učitavam…</p>'; };

  // Tabela za knjigovodstvo: svaki obrok u mesecu, pa zbir. Otvara se u Excelu (tačka-zarez, UTF-8).
  function csvDownload(f) {
    const os = monthCache.orders.filter(o => o.firm_id === f.id).slice().sort((a, b) => a.day.localeCompare(b.day));
    const lock = (monthCache.locks || []).find(l => l.firm_id === f.id), disc = lock ? lock.discount_pct : f.discount_pct || 0;
    const full = os.reduce((a, o) => a + o.qty * o.price, 0), due = lock ? lock.amount_due : Math.round(full * (100 - disc) / 100);
    const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const rows = [['Datum', 'Dan', 'Ime', 'Jelo', 'Količina', 'Cena (RSD)', 'Iznos (RSD)']].concat(os.map(o => { const d = fromIso(o.day); return [d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() + '.', DAYS[d.getDay()], o.employee_id ? whoNm(o.employee_id) : 'Bez imena', dishNm(o.dish_id), o.qty, o.price, o.qty * o.price]; }));
    rows.push([], ['', '', '', 'Ukupno po cenovniku', sumQty(os), '', full]);
    if (disc) rows.push(['', '', '', 'Popust ' + disc + '%', '', '', due - full]);
    rows.push(['', '', '', 'Za naplatu', '', '', due]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(x => x.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'kod-cesme-' + (f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'firma') + '-' + st.month + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* Preplata: uplate koje upisuje restoran i stanje firme (uplaćeno, potrošeno, poručeno unapred). */
  let payCache = { key: null };
  async function loadPay(fid) {
    const [p, b] = await Promise.all([sb.from('payments').select('*').eq('firm_id', fid).order('paid_on', { ascending: false }), sb.rpc('firm_balance', me.role === 'restaurant' ? { p_firm: fid } : {})]);
    payCache = { key: fid, rows: p.error ? null : p.data || [], bal: b.error || !b.data ? null : (Array.isArray(b.data) ? b.data[0] : b.data) };
  }
  function payBlock(f) {
    if (payCache.key !== f.id) { later(loadPay(f.id), () => { payCache = { key: f.id, rows: null }; }); return '<div class="panel"><p>Učitavam uplate…</p></div>'; }
    if (!payCache.rows || !payCache.bal) return '';
    const b = payCache.bal, left = b.paid - b.spent - b.reserved, rest = me.role === 'restaurant';
    return `<div class="panel pay"><h2 style="font-size:1.3rem">Preplata</h2>
      <div class="sum bal"><div><span>Uplaćeno</span><b>${rsd(b.paid)}</b></div><div><span>Potrošeno do danas</span><b>${rsd(b.spent)}</b></div><div><span>Poručeno unapred</span><b>${rsd(b.reserved)}</b></div><div><span>Preostalo</span><b class="${left < 0 ? 'neg' : ''}">${rsd(left)}</b></div></div>
      ${left < 0 ? `<p class="warnmsg">Uplate ne pokrivaju poručene obroke: nedostaje ${rsd(-left)}.</p>` : ''}
      ${payCache.rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Datum uplate</th><th class="num">Iznos</th><th>Napomena</th>${rest ? '<th><span class="sr">Radnje</span></th>' : ''}</tr></thead><tbody>
      ${payCache.rows.map(p => `<tr><td>${longDate(p.paid_on)} ${p.paid_on.slice(0, 4)}.</td><td class="num">${rsd(p.amount)}</td><td>${esc(p.note || '')}</td>${rest ? `<td class="num"><button class="linkbtn" data-act="pay-del" data-id="${p.id}">Obriši</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="note" style="margin-top:12px">Još nema upisanih uplata.</p>'}
      ${rest ? `<form class="p-form inline" id="payForm" data-firm="${f.id}"><label>Datum uplate<input name="paid_on" type="date" required value="${todayIso()}"></label><label>Iznos (RSD)<input name="amount" type="number" step="1" required placeholder="npr. 50000"></label><label>Napomena<input name="note" maxlength="160" placeholder="npr. izvod br. 12"></label><button class="btn btn-navy btn-sm" type="submit">Upiši uplatu</button></form>
      <p class="note">Za ispravku ili povraćaj upišite iznos sa minusom.</p>` : '<p class="note" style="margin-top:12px">Uplate upisuje restoran kad novac stigne.</p>'}</div>`;
  }
  const monthReady = () => (st.month || (st.month = todayIso().slice(0, 7))) && monthCache.key === st.month + (me.role === 'restaurant' ? '' : firm.id);

  function firmBilling(f) {
    if (!monthReady()) return monthWait('Obračun');
    const os = monthCache.orders.filter(o => o.firm_id === f.id), rest = me.role === 'restaurant';
    const lock = (monthCache.locks || []).find(l => l.firm_id === f.id);
    const ff = lock ? { discount_pct: lock.discount_pct } : f;     // zaključen mesec se računa sa popustom koji je tada važio
    const byDay = {}, byWho = {};
    os.forEach(o => { (byDay[o.day] = byDay[o.day] || []).push(o); (byWho[o.employee_id || ''] = byWho[o.employee_id || ''] || []).push(o); });
    const days = Object.keys(byDay).sort();
    const who = Object.keys(byWho).map(id => ({ id, name: whoNm(id), os: byWho[id] })).sort((a, b) => (!a.id - !b.id) || a.name.localeCompare(b.name));
    const total = lock ? lock.amount_due : sumAmt(os, f);
    return `<div class="p-head"><div>${rest ? '<button class="linkbtn plain" data-act="bill-close">← Sve firme</button>' : ''}<h1>Obračun${rest ? ' · ' + esc(f.name) : ''}</h1><p>${payText(f)}</p></div>
      <div class="controls">${monthPick()}${days.length ? `<button class="btn btn-line btn-sm" data-act="csv" data-firm="${f.id}">Preuzmi tabelu</button><button class="btn btn-line btn-sm" data-act="print">Štampaj</button>` : ''}</div></div>
    ${lock ? `<p class="newbar">Mesec je zaključen ${dt(lock.locked_at)}. Iznosi se više ne menjaju.${rest ? ` <button class="btn btn-line btn-sm" data-act="unlock" data-firm="${f.id}">Otključaj</button>` : ''}</p>`
      : rest && monthPast() && days.length ? `<p class="newbar">Mesec je prošao. Kad proverite brojke, zaključajte ga da se iznosi više ne menjaju. <button class="btn btn-navy btn-sm" data-act="lock" data-firm="${f.id}">Zaključi mesec</button></p>` : ''}
    <div class="panel">${days.length ? `<h2 style="font-size:1.3rem">Po danima</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Dan</th><th class="num">Obroka</th><th class="num">Iznos</th></tr></thead><tbody>
      ${days.map(d => `<tr><td>${longDate(d)}</td><td class="num">${sumQty(byDay[d])}</td><td class="num">${rsd(sumAmt(byDay[d], ff))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Ukupno${ff.discount_pct ? ' (sa popustom ' + ff.discount_pct + '%)' : ''}</td><td class="num">${sumQty(os)}</td><td class="num">${rsd(total)}</td></tr></tfoot></table></div>`
      : '<p>U ovom mesecu nema porudžbina.</p>'}${days.length && dueText(f) ? `<p class="note" style="margin-top:14px">${dueText(f)}</p>` : ''}</div>
    ${days.length ? `<div class="panel"><h2 style="font-size:1.3rem">Po osobama</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ime</th><th class="num">Obroka</th><th class="num">Iznos</th></tr></thead><tbody>
      ${who.map(w => `<tr><td>${esc(w.name)}</td><td class="num">${sumQty(w.os)}</td><td class="num">${rsd(sumAmt(w.os, ff))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Ukupno</td><td class="num">${sumQty(os)}</td><td class="num">${rsd(total)}</td></tr></tfoot></table></div></div>` : ''}
    ${f.payment === 'preplata' && st.v8 ? payBlock(f) : ''}`;
  }

  /* ---------- RESTORAN ---------- */
  function restaurantView() {
    const tabs = [['kuhinja', 'Kuhinja'], ['meni', 'Meni'], ['firme', 'Firme'], ['obracun', 'Obračun'], ['ocene', 'Ocene gostiju'], ['podesavanja', 'Podešavanja']];
    if (!st.tab) st.tab = 'kuhinja';
    const v = { kuhinja: kitchen, meni: menuEditor, firme: firmsView, obracun: restBilling, ocene: restRatings, podesavanja: restSettings }[st.tab] || kitchen;
    return shell(main(v()), tabs);
  }

  function kitchen() {
    const days = dayList();
    const seen = Number(localStorage.getItem('kc-seen') || 0);
    const strip = weekStrip(days, ds => { const n = sumQty(D.orders.filter(o => o.day === ds)); return { cls: orderOpen(ds) ? '' : 'lock', text: obr(n) }; });
    const day = st.day, m = dishesOf(day), os = D.orders.filter(o => o.day === day);
    const fids = [...new Set(os.map(o => o.firm_id))].sort((a, b) => (slotOf(a, day) || '99').localeCompare(slotOf(b, day) || '99') || firmById(a).name.localeCompare(firmById(b).name));
    const fs = fids.map(firmById);
    const isNew = o => new Date(o.updated_at).getTime() > seen;
    const newCount = os.filter(isNew).length;
    const dishName = id => { const d = dishById(id); return d ? d.name : '?'; };
    const special = os.filter(o => o.employee_id).map(o => ({ o, p: personById(o.employee_id) })).filter(x => x.p && (algText(x.p) || x.o.note))
      .map(x => Object.assign(x, { c: clash(x.p, dishById(x.o.dish_id)) })).sort((a, b) => (b.c.hard.length - a.c.hard.length) || (b.c.soft.length - a.c.soft.length));
    const nClash = special.filter(x => x.c.hard.length).length;
    const unset = m.filter(x => !x.allergens_set).length;
    return `<div class="p-head"><div><h1>Kuhinja</h1><p>Sve porudžbine stižu ovde čim ih firma upiše, a u „Praćenju porudžbina“ pomerate svaku firmu korak po korak do dostave. Stranica se sama osvežava.</p></div>
      <div class="controls"><button class="btn btn-line btn-sm" data-act="refresh">Osveži</button><button class="btn btn-line btn-sm" data-act="print">Štampaj</button>${os.some(o => o.employee_id) ? '<button class="btn btn-line btn-sm" data-act="labels">Nalepnice</button>' : ''}</div></div>
    ${strip}
    <div class="panel kitchen">
      <div class="panel-head"><h2>${longDate(day)}</h2>${day in D.closed ? '<span class="pill lock">Neradan dan</span>' : ''}${orderOpen(day) ? `<span class="pill">Još se menja do: ${deadlineText(day, settings.order_cutoff_hour)}</span>` : '<span class="pill lock">Konačno</span>'}</div>
      ${newCount ? `<p class="newbar">${newCount} ${newCount === 1 ? 'nova promena' : 'novih promena'} od poslednjeg pregleda <button class="btn btn-navy btn-sm" data-act="seen">Označi kao viđeno</button></p>` : ''}
      ${!m.length ? '<p class="note" style="margin-top:10px">Za ovaj dan nema menija. Unesite ga u delu „Meni“.</p>' : ''}
      ${st.statusOn ? kitchenStatus(day, fs) : ''}
      ${os.length ? `<h3 class="h-sub">Koliko čega kuvamo · ukupno ${sumQty(os)}</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Jelo</th>${fs.map(f => `<th class="num">${esc(f.name)}</th>`).join('')}<th class="num">Ukupno</th></tr></thead>
      <tbody>${m.map(x => { const t = sumQty(os.filter(o => o.dish_id === x.id)); return `<tr><td>${esc(x.name)}</td>${fs.map(f => { const n = sumQty(os.filter(o => o.firm_id === f.id && o.dish_id === x.id)); return `<td class="num">${n || '·'}</td>`; }).join('')}<td class="num"><b>${t}</b></td></tr>`; }).join('')}</tbody>
      <tfoot><tr><td>Ukupno</td>${fs.map(f => `<td class="num">${sumQty(os.filter(o => o.firm_id === f.id))}</td>`).join('')}<td class="num">${sumQty(os)}</td></tr></tfoot></table></div>
      ${unset ? `<p class="warnmsg">Za ${unset} ${unset === 1 ? 'jelo' : 'jela'} ovog dana alergeni nisu upisani, pa portal ne može da upozori goste. Upišite ih u delu „Meni“.</p>` : ''}
      ${special.length ? `<h3 class="h-sub warn-h">Alergeni i napomene · ${special.length}${nClash ? ` · <span class="clash-n">${nClash} ${nClash === 1 ? 'sukob' : 'sukoba'} sa jelom</span>` : ''}</h3>
      <div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Firma</th><th>Ime</th><th>Jelo</th><th>Pazi na</th><th>Jelo i ova osoba</th></tr></thead><tbody>
      ${special.map(({ o, p, c }) => `<tr class="${c.hard.length ? 'row-clash' : ''}"><td>${esc(firmById(o.firm_id).name)}</td><td>${esc(p.full_name)}</td><td>${esc(dishName(o.dish_id))}</td><td>${algBadge(p)}${o.note ? ` <span class="note">${esc(o.note)}</span>` : ''}</td>
        <td>${c.hard.length ? `<b class="clash">SUKOB · ${esc(clashText({ hard: c.hard, soft: [] }))}</b>` : ''}${c.soft.length ? `<div class="clash soft">${esc(clashText({ hard: [], soft: c.soft }))}</div>` : ''}${!c.hard.length && !c.soft.length ? (algText(p) ? (dishById(o.dish_id) && dishById(o.dish_id).allergens_set ? '<span class="note">u redu</span>' : '<span class="note">alergeni jela nisu upisani</span>') : '') : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <h3 class="h-sub">Pakovanje i dostava</h3>
      <div class="pack">${fs.map(f => { const fo = os.filter(o => o.firm_id === f.id); const named = fo.filter(o => o.employee_id); const bulk = fo.filter(o => !o.employee_id);
        const xs = st.statusOn ? dayStat(f.id, day) : null, cx = st.statusOn ? cancelsOf(f.id, day) : [];
        return `<section class="pack-firm"><header><b>${esc(f.name)}</b>${xs ? `<div class="st-wrap">${stPill(xs.problem ? 'problem' : xs.k)}</div>` : ''}<span>${esc(slotOf(f.id, day) || 'termin nije izabran')}${f.address ? ' · ' + esc(f.address) : ''}</span><span class="cnt">${obr(sumQty(fo))}</span></header>
        <ul>${named.map(o => { const p = personById(o.employee_id) || { full_name: '?' }; const c = clash(p, dishById(o.dish_id)); return `<li class="${isNew(o) ? 'is-new' : ''}"><span>${esc(p.full_name)}</span><span>${esc(dishName(o.dish_id))}</span>${algBadge(p)}${c.hard.length ? `<b class="clash">SUKOB · ${esc(c.hard.join(', '))}</b>` : ''}${o.note ? `<span class="note">${esc(o.note)}</span>` : ''}${isNew(o) ? '<span class="tag rec">novo</span>' : ''}</li>`; }).join('')}
        ${bulk.map(o => `<li class="${isNew(o) ? 'is-new' : ''}"><span>Bez imena</span><span>${o.qty} × ${esc(dishName(o.dish_id))}</span>${isNew(o) ? '<span class="tag rec">novo</span>' : ''}</li>`).join('')}
        ${cx.map(c => `<li class="is-cancel"><span>${esc(c.person_name || 'Bez imena')}</span><span>${c.employee_id ? '' : c.qty + ' × '}${esc(c.dish_name || '')}</span>${stPill('otkazana', c.at)}</li>`).join('')}</ul></section>`; }).join('')}</div>`
      : '<p style="margin-top:14px">Za ovaj dan još nema porudžbina.</p>'}
      ${logBlock(null, day)}
      <p class="note" style="margin-top:18px">Poslednje osvežavanje: ${bgNow().toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit' })}</p>
    </div>
    <div class="labels" aria-hidden="true">${fs.map(f => { const slot = slotOf(f.id, day); return os.filter(o => o.firm_id === f.id && o.employee_id).map(o => { const p = personById(o.employee_id) || { full_name: '?' }, a = algText(p);
      return `<div class="lbl"><b>${esc(p.full_name)}</b><span>${esc(f.name)}</span><span class="lbl-d">${esc(dishName(o.dish_id))}</span>${a ? `<span class="lbl-a">Pazi: ${esc(a)}</span>` : ''}${o.note ? `<span class="lbl-n">${esc(o.note)}</span>` : ''}<small>${shortDate(day)}${slot ? ' · ' + esc(slot) : ''}</small></div>`; }).join(''); }).join('')}</div>`;
  }

  // Praćenje: svaka firma tog dana, njen status i sledeći korak.
  function kitchenStatus(day, fs) {
    const extra = [...new Set(D.cancels.filter(c => c.day === day).map(c => c.firm_id))].filter(id => !fs.some(f => f.id === id)).map(firmById).filter(Boolean);
    const list = fs.concat(extra);
    if (!list.length) return '';
    const rows = list.map(f => ({ f, x: dayStat(f.id, day), n: sumQty(firmOrders(f.id, day)), c: cancelsOf(f.id, day) }));
    const waiting = rows.filter(r => r.x.k === 'poslata').length;
    const cnt = k => rows.filter(r => r.x.k === k).length;
    return `<h3 class="h-sub">Praćenje porudžbina</h3>
      <div class="st-sum">${STEPS.map(([k, t]) => `<span class="st st-${k}${cnt(k) ? '' : ' zero'}">${t} <b>${cnt(k)}</b></span>`).join('')}${rows.some(r => r.x.problem) ? `<span class="st st-problem">Problem <b>${rows.filter(r => r.x.problem).length}</b></span>` : ''}
        ${waiting > 1 ? `<button class="btn btn-navy btn-sm" data-act="st-all">Prihvati sve (${waiting})</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl st-tbl stack"><thead><tr><th>Firma</th><th>Termin</th><th class="num">Obroka</th><th>Status</th><th>Sledeći korak</th></tr></thead><tbody>
      ${rows.map(({ f, x, n, c }) => `<tr class="${x.problem ? 'row-clash' : ''}"><td><b>${esc(f.name)}</b>${c.length ? `<div class="note">${c.length} ${c.length === 1 ? 'otkazan obrok' : 'otkazana obroka'}</div>` : ''}</td>
        <td class="nowrap">${esc(slotOf(f.id, day) || '–')}</td><td class="num">${n}</td>
        <td>${stPill(x.k, x.at)}${x.k === 'dostavljena' && x.s.delivered_by && x.s.delivered_by !== 'restoran' ? `<div class="note">potvrdio: ${esc(x.s.delivered_by)}</div>` : ''}${problemLine(x)}</td>
        <td class="nowrap">${NEXT[x.k] ? `<button class="btn btn-navy btn-sm" data-act="st" data-st="${NEXT[x.k][0]}" data-firm="${f.id}">${NEXT[x.k][1]}</button>` : ''}
          ${x.problem ? `<button class="btn btn-line btn-sm" data-act="st" data-st="resolve" data-firm="${f.id}">Rešeno</button>` : ''}
          ${x.manual ? `<button class="linkbtn plain" data-act="st" data-st="undo" data-firm="${f.id}">Vrati korak</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  /* ---------- ocene obroka (po želji; vidi ih samo restoran) ---------- */
  const starTxt = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
  let rateCache = { key: null };
  async function loadRate() {
    const t = todayIso(), a = iso(addDays(fromIso(t), -7));
    const os = await all(() => sb.from('orders').select('day,dish_id').eq('employee_id', me.id).gte('day', a).lte('day', t).order('day'));
    const ids = [...new Set(os.map(o => o.dish_id))];
    const ds = ids.length ? ((await sb.from('dishes').select('id,name').in('id', ids)).data || []) : [];
    const r = await sb.from('meal_ratings').select('*').eq('employee_id', me.id).gte('day', a).lte('day', t);
    rateCache = { key: t, orders: os.slice().sort((x, y) => y.day.localeCompare(x.day)), dishes: ds, ratings: r.error ? null : r.data || [] };
  }
  function rateView() {
    if (rateCache.key !== todayIso()) { if (st.loadErr) return '<p>Ocene nisu mogle da se učitaju.</p>'; const fl = [st.msg, st.err]; loadRate().then(() => { st.msg = fl[0]; st.err = fl[1]; render(); }, e => { st.loadErr = 1; say(rpcErr(e), true); render(); }); return '<p>Učitavam…</p>'; }
    const head = `<div class="p-head"><div><h1>Kako je bilo?</h1><p>Po želji: ocenite obrok zvezdicama ili napišite koju reč kuvaru, pohvalu ili primedbu. Ocenu i komentar vidi samo restoran.</p></div></div>`;
    if (rateCache.ratings === null) return head + '<div class="panel"><p>Ocenjivanje još nije uključeno.</p></div>';
    if (!rateCache.orders.length) return head + '<div class="panel"><p>U poslednjih 7 dana nemate obrok za ocenu.</p></div>';
    const dn = id => (rateCache.dishes.find(d => d.id === id) || {}).name || '';
    return head + rateCache.orders.map(o => {
      const r = rateCache.ratings.find(x => x.day === o.day), k = 'r' + o.day;
      return `<form class="panel rate-form" data-day="${o.day}"><div class="panel-head"><h2 style="font-size:1.3rem">${longDate(o.day)}</h2>${r ? '<span class="pill">Poslato kuvaru</span>' : ''}</div>
        <p class="rate-dish">${esc(dn(o.dish_id))}</p>
        <fieldset class="stars"><legend>Ocena</legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" id="${k}-${n}" name="stars" value="${n}" ${r && r.stars === n ? 'checked' : ''}><label for="${k}-${n}" title="${n} od 5">★<span class="sr">${n} od 5</span></label>`).join('')}</fieldset>
        <label class="p-note">Komentar za kuvara (po želji)<textarea name="comment" maxlength="500" rows="2" placeholder="npr. gulaš je bio odličan">${esc(r && r.comment || '')}</textarea></label>
        <div class="row-btns"><button class="btn btn-navy btn-sm" type="submit">${r ? 'Sačuvaj izmenu' : 'Pošalji kuvaru'}</button>${r ? `<button class="linkbtn plain" type="button" data-act="rate-del" data-day="${o.day}">Obriši ocenu</button>` : ''}</div></form>`;
    }).join('');
  }
  let rrCache = { key: null };
  async function loadRR() {
    const t = todayIso(), a = iso(addDays(fromIso(t), -30));
    const r = await sb.from('meal_ratings').select('*').gte('day', a).lte('day', t).order('updated_at', { ascending: false });
    rrCache = { key: t, rows: r.error ? null : r.data || [] };
  }
  function restRatings() {
    if (rrCache.key !== todayIso()) { if (st.loadErr) return '<p>Ocene nisu mogle da se učitaju.</p>'; later(loadRR(), e => { st.loadErr = 1; say(rpcErr(e), true); }); return '<p>Učitavam…</p>'; }
    const head = `<div class="p-head"><div><h1>Ocene gostiju</h1><p>Poslednjih 30 dana. Ocene i komentare vidite samo vi; firma i kolege ih ne vide.</p></div><div class="controls"><button class="btn btn-line btn-sm" data-act="rr-refresh">Osveži</button></div></div>`;
    if (rrCache.rows === null) return head + '<div class="panel"><p>Ocenjivanje još nije uključeno.</p></div>';
    const rows = rrCache.rows;
    if (!rows.length) return head + '<div class="panel"><p>Još nema ocena. Zaposleni ocenjuju obrok po želji, u delu „Oceni obrok“.</p></div>';
    const by = {};
    rows.forEach(r => { const x = by[r.dish_name] = by[r.dish_name] || { n: 0, sum: 0, cnt: 0, com: 0 }; x.cnt++; if (r.stars) { x.n++; x.sum += r.stars; } if (r.comment) x.com++; });
    const dishes = Object.entries(by).map(([name, x]) => ({ name, avg: x.n ? x.sum / x.n : 0, ...x })).sort((a, b) => b.avg - a.avg || b.n - a.n);
    const avgAll = rows.filter(r => r.stars).reduce((a, r) => a + r.stars, 0) / (rows.filter(r => r.stars).length || 1);
    return head + `<div class="panel"><div class="panel-head"><h2 style="font-size:1.3rem">Jela</h2><span class="pill">Prosek ${avgAll.toFixed(1).replace('.', ',')} od 5 · ${rows.filter(r => r.stars).length} ocena</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Jelo</th><th>Prosek</th><th class="num">Ocena</th><th class="num">Komentara</th></tr></thead><tbody>
      ${dishes.map(d => `<tr><td>${esc(d.name)}</td><td><span class="stars-ro" aria-label="${d.avg.toFixed(1)} od 5">${starTxt(Math.round(d.avg))}</span> ${d.n ? d.avg.toFixed(1).replace('.', ',') : '–'}</td><td class="num">${d.n}</td><td class="num">${d.com}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="panel"><h2 style="font-size:1.3rem">Komentari</h2>
      ${rows.filter(r => r.comment).map(r => { const p = personById(r.employee_id), f = firmById(r.firm_id); return `<div class="rv"><div class="rv-top"><span class="stars-ro">${starTxt(r.stars)}</span><b>${esc(r.dish_name)}</b><span class="note">${shortDate(r.day)} · ${esc(p ? p.full_name : '')}${f ? ', ' + esc(f.name) : ''}</span></div><p>${esc(r.comment)}</p></div>`; }).join('') || '<p class="note">Još nema komentara.</p>'}</div>`;
  }

  function menuEditor() {
    const t = fromIso(todayIso());
    const mon = addDays(t, -((t.getDay() + 6) % 7) + 7 * st.week);
    const days = Array.from({ length: 7 }, (_, i) => iso(addDays(mon, i)));
    const label = st.week === 0 ? 'Ova nedelja' : st.week === 1 ? 'Sledeća nedelja' : st.week === -1 ? 'Prošla nedelja' : 'Nedelja od ' + shortDate(days[0]);
    if (!st.menuKey || st.menuKey !== days[0]) { if (st.loadErr) return '<p>Meni nije mogao da se učita.</p>'; later(loadWeek(days), e => { st.loadErr = 1; say(rpcErr(e), true); }); return '<p>Učitavam…</p>'; }
    const ed = st.edit;
    return `<div class="p-head"><div><h1>Meni</h1><p>Firme vide jela čim ih unesete. Jelo koje je neko već poručio ne može da se obriše, ali može da mu se promeni naziv.</p></div>
      <div class="controls"><button class="btn btn-line btn-sm" data-act="week" data-d="-1" aria-label="Prethodna nedelja">←</button><b class="wk">${label}<br><span class="note">${shortDate(days[0])} – ${shortDate(days[6])}</span></b><button class="btn btn-line btn-sm" data-act="week" data-d="1" aria-label="Sledeća nedelja">→</button>
      <button class="btn btn-navy btn-sm" data-act="copy-week">Prepiši prethodnu nedelju</button></div></div>
    ${days.map(ds => { const m = st.weekDishes.filter(x => x.day === ds), off = st.weekClosed && st.weekClosed.includes(ds); return `<div class="panel menu-day"><div class="panel-head"><h2 style="font-size:1.35rem">${longDate(ds)}</h2><span class="note">${off ? '<span class="pill lock">Neradan dan</span> ' : ''}${m.length ? m.length + ' jela' : 'nema menija'}${st.weekClosed ? ` · <button class="linkbtn plain" data-act="${off ? 'day-open' : 'day-close'}" data-day="${ds}">${off ? 'Vrati kao radni dan' : 'Označi kao neradan'}</button>` : ''}</span></div>
      <ul class="rows">${m.map(x => ed === x.id ? `<li class="edit">${dishForm(ds, x)}</li>` : `<li><div><span class="n">${esc(x.name)}${tagHtml(x.tags)}</span>${x.description ? `<div class="d">${esc(x.description)}</div>` : ''}<div class="d">${x.allergens_set ? dishAl(x) + ((x.allergens || []).some(k => DIET.includes(k)) ? ` <span class="dal">· ${(x.allergens || []).filter(k => DIET.includes(k)).map(k => DAL[k]).join(', ')}</span>` : '') : '<span class="clash soft">Alergeni nisu upisani</span>'}${x.max_qty ? `<span class="dal">Najviše ${x.max_qty} porcija dnevno</span>` : ''}</div></div><span class="p">${rsd(x.price)}</span>
        <div class="nowrap"><button class="linkbtn plain" data-act="dish-edit" data-id="${x.id}">Izmeni</button><button class="linkbtn" data-act="dish-del" data-id="${x.id}">Obriši</button></div></li>`).join('')}
      ${ed === 'new-' + ds ? `<li class="edit">${dishForm(ds)}</li>` : ''}</ul>
      ${ed === 'new-' + ds ? '' : `<button class="btn btn-line btn-sm" style="margin-top:12px" data-act="dish-new" data-day="${ds}">+ Dodaj jelo</button>`}</div>`; }).join('')}`;
  }
  function dishForm(day, x) {
    x = x || { name: '', description: '', price: '', tags: [], allergens: [], traces: [] };
    const boxes = (nm, have, list) => list.map(([k, t]) => `<label><input type="checkbox" name="${nm}" value="${k}" ${(have || []).includes(k) ? 'checked' : ''}> ${t}</label>`).join('');
    return `<form class="p-form dish-form" data-day="${day}" data-id="${x.id || ''}">
      <label>Naziv<input name="name" required maxlength="80" value="${esc(x.name)}"></label>
      <label>Opis<input name="description" maxlength="160" value="${esc(x.description || '')}" placeholder="npr. sa pire krompirom"></label>
      <label>Cena (RSD)<input name="price" type="number" min="0" step="10" required value="${esc(x.price)}"></label>
      ${st.v8 ? `<label class="wide">Najviše porcija za taj dan (prazno = bez ograničenja)<input name="max_qty" type="number" min="1" step="1" style="max-width:200px" value="${esc(x.max_qty || '')}" placeholder="bez ograničenja"></label>` : ''}
      <fieldset class="alg tags"><legend>Oznake</legend>${TAGS.map(([k, t]) => `<label><input type="checkbox" name="t" value="${k}" ${x.tags.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</fieldset>
      <fieldset class="alg wide"><legend>Jelo sadrži (označite sve, uključujući sos, prilog i hleb koji ide uz jelo)</legend>${boxes('al', x.allergens, DISH_AL)}</fieldset>
      <fieldset class="alg wide"><legend>Može sadržati tragove (ista friteza, daska, ulje)</legend>${boxes('tr', x.traces, DISH_AL.filter(([k]) => !DIET.includes(k)))}</fieldset>
      <label class="wide">Sastojci (vide ih gosti)<input name="ingredients" maxlength="400" value="${esc(x.ingredients || '')}" placeholder="npr. kiseli kupus, mleveno juneće i svinjsko meso, pirinač, suva rebra, luk, začini"></label>
      <p class="note wide">Ako ništa ne označite i sačuvate, jelo se vodi kao „bez alergena sa spiska“. Gostu sa alergijom portal tada ne prikazuje upozorenje.</p>
      <div class="row-btns"><button class="btn btn-navy btn-sm" type="submit">Sačuvaj</button><button class="btn btn-line btn-sm" type="button" data-act="dish-cancel">Odustani</button></div></form>`;
  }
  async function loadWeek(days) {
    const { data, error } = await sb.from('dishes').select('*').gte('day', days[0]).lte('day', days[6]).order('day').order('sort').order('created_at');
    if (error) throw error;
    const cd = await sb.from('closed_days').select('day').gte('day', days[0]).lte('day', days[6]);   // db/008
    st.weekClosed = cd.error ? null : (cd.data || []).map(x => x.day);
    st.weekDishes = data; st.menuKey = days[0]; st.weekDays = days;
  }

  function firmsView() {
    const sel = st.firm && firmById(st.firm);
    if (sel) return firmDetail(sel);
    const staff = D.people.filter(p => p.role === 'restaurant' && !gone(p));
    return `<div class="p-head"><div><h1>Firme</h1><p>Otvorite firmu, napravite nalog njenom administratoru i pošaljite mu podatke za prijavu.</p></div></div>
    <div class="panel"><div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Firma</th><th>Ko poručuje</th><th>Plaćanje</th><th class="num">Ljudi</th><th class="num">Danas + 13 dana</th><th><span class="sr">Radnje</span></th></tr></thead><tbody>
      ${D.firms.map(f => `<tr class="${f.active ? '' : 'off'}"><td><b>${esc(f.name)}</b>${f.address ? `<div class="note">${esc(f.address)}</div>` : ''}</td><td>${f.mode === 'self' ? 'Svako za sebe' : 'Administrator'}</td>
        <td>${f.payment === 'preplata' ? 'Preplata' + (f.discount_pct ? ' −' + f.discount_pct + '%' : '') : 'Faktura' + (f.payment_days ? ', ' + f.payment_days + ' dana' : '')}</td><td class="num">${myFirmPeople(f.id).length}</td>
        <td class="num">${sumQty(D.orders.filter(o => o.firm_id === f.id))}</td><td class="num"><button class="btn btn-line btn-sm" data-act="firm-open" data-id="${f.id}">Otvori</button></td></tr>`).join('') || '<tr><td colspan="6">Još nema firmi.</td></tr>'}
    </tbody></table></div></div>
    <div class="grid2">
      <div class="panel"><h2 style="font-size:1.3rem">Nova firma</h2>${firmForm()}</div>
      <div class="panel"><h2 style="font-size:1.3rem">Nalozi restorana</h2><p class="note">Ko od vas vidi kuhinju i menja meni.</p>
        <ul class="plain-list">${staff.map(p => `<li>${esc(p.full_name)} <span class="note">${esc(p.email || showPhone(p.phone))}</span></li>`).join('')}</ul>
        <form class="p-form inline" id="addStaff"><label>Ime<input name="full_name" required></label><label>Broj mobilnog<input name="phone" type="tel" required placeholder="065 123 4567"></label><button class="btn btn-line btn-sm" type="submit">Dodaj</button></form>
        ${st.cred && st.cred.firm === 'staff' ? credCard(st.cred) : ''}
      </div>
    </div>`;
  }
  function firmForm(f) {
    f = f || { name: '', address: '', contact: '', payment: 'faktura', discount_pct: 0, note: '', active: true };
    return `<form class="p-form" id="firmForm" data-id="${f.id || ''}">
      <label>Naziv firme<input name="name" required maxlength="100" value="${esc(f.name)}"></label>
      <label>Adresa za dostavu<input name="address" maxlength="160" value="${esc(f.address || '')}"></label>
      <label>Kontakt (ime, telefon)<input name="contact" maxlength="160" value="${esc(f.contact || '')}"></label>
      <label>Plaćanje<select name="payment"><option value="faktura" ${f.payment === 'faktura' ? 'selected' : ''}>Mesečna faktura (standardne cene)</option><option value="preplata" ${f.payment === 'preplata' ? 'selected' : ''}>Preplata unapred (povoljnije)</option></select></label>
      <label>Popust za preplatu (%)<input name="discount_pct" type="number" min="0" max="50" value="${esc(f.discount_pct)}"></label>
      <label>Valuta fakture (dana)<input name="payment_days" type="number" min="0" max="120" value="${esc(f.payment_days || 0)}"></label>
      <label>Napomena (vidi samo restoran)<input name="note" maxlength="300" value="${esc(firmNote(f))}"></label>
      ${f.id ? `<label class="check"><input type="checkbox" name="active" ${f.active ? 'checked' : ''}> Firma je aktivna (isključite da privremeno ne može da poručuje)</label>` : ''}
      <button class="btn btn-navy btn-sm" type="submit">${f.id ? 'Sačuvaj izmene' : 'Napravi firmu'}</button></form>`;
  }
  function firmDetail(f) {
    return `<div class="p-head"><div><button class="linkbtn plain" data-act="firm-close">← Sve firme</button><h1>${esc(f.name)}</h1><p>${f.mode === 'self' ? 'Svako bira za sebe' : 'Administrator poručuje za sve'} · ${f.payment === 'preplata' ? 'preplata' : 'faktura'}</p></div></div>
      ${peopleBlock(f, false)}
      <div class="panel"><h2 style="font-size:1.3rem">Podaci o firmi</h2>${firmForm(f)}</div>`;
  }

  function restBilling() {
    if (!monthReady()) return monthWait('Obračun');
    const bf = st.billFirm && firmById(st.billFirm);
    if (bf) return firmBilling(bf);
    const os = monthCache.orders, locks = monthCache.locks || [], past = monthPast() && st.v8;
    const rows = D.firms.map(f => { const fo = os.filter(o => o.firm_id === f.id), l = locks.find(x => x.firm_id === f.id); return { f, l, n: sumQty(fo), full: sumAmt(fo, null), pay: l ? l.amount_due : sumAmt(fo, f) }; }).filter(r => r.n || r.l);
    return `<div class="p-head"><div><h1>Obračun</h1><p>Za fakture i proveru preplate. Cena je ona koja je važila kad je obrok poručen. Otvorite firmu za obračun po danima i po osobama, tabelu za knjigovodstvo i uplate.</p></div><div class="controls">${monthPick()}</div></div>
    <div class="panel">${rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Firma</th><th>Plaćanje</th><th class="num">Obroka</th><th class="num">Po cenovniku</th><th class="num">Za naplatu</th><th>Mesec</th><th><span class="sr">Radnje</span></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.f.name)}</td><td>${r.f.payment === 'preplata' ? 'Preplata' + (r.f.discount_pct ? ' −' + r.f.discount_pct + '%' : '') : 'Faktura' + (r.f.payment_days ? ', ' + r.f.payment_days + ' dana' : '')}</td><td class="num">${r.n}</td><td class="num">${rsd(r.full)}</td><td class="num"><b>${rsd(r.pay)}</b></td>
        <td>${r.l ? '<span class="pill lock">Zaključen</span>' : '<span class="note">otvoren</span>'}</td>
        <td class="num nowrap"><button class="btn btn-line btn-sm" data-act="bill-open" data-firm="${r.f.id}">Otvori</button>${r.l ? `<button class="linkbtn plain" data-act="unlock" data-firm="${r.f.id}">Otključaj</button>` : past ? `<button class="linkbtn plain" data-act="lock" data-firm="${r.f.id}">Zaključi</button>` : ''}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Ukupno</td><td></td><td class="num">${rows.reduce((a, r) => a + r.n, 0)}</td><td class="num">${rsd(rows.reduce((a, r) => a + r.full, 0))}</td><td class="num">${rsd(rows.reduce((a, r) => a + r.pay, 0))}</td><td></td><td></td></tr></tfoot></table></div>`
      : '<p>U ovom mesecu nema porudžbina.</p>'}</div>`;
  }

  /* ---------- dnevnik izmena (db/008): ko je i kada upisao, promenio ili obrisao obrok ---------- */
  let logCache = { key: null };
  function logBlock(fid, day) {
    if (!st.v8) return '';
    if (!st.open.log) return '<p class="log-btn"><button class="linkbtn plain" data-act="log-open">Prikaži ko je šta menjao za ovaj dan</button></p>';
    const key = (fid || '') + '|' + day;
    if (logCache.key !== key) {
      later((async () => { let q = sb.from('order_log').select('*').eq('day', day); if (fid) q = q.eq('firm_id', fid); const { data, error } = await q.order('at', { ascending: false }).limit(300); if (error) throw error; logCache = { key, rows: data }; })(), () => { logCache = { key, rows: null }; });
      return '<p class="note log-btn">Učitavam izmene…</p>';
    }
    const rows = logCache.rows;
    if (!rows) return '<p class="note log-btn">Izmene nisu mogle da se učitaju.</p>';
    const n = (d, q) => esc(d || '') + (q > 1 ? ' × ' + q : '');
    const what = r => r.action === 'novo' ? 'poručeno: ' + n(r.dish_name, r.qty) : r.action === 'brisanje' ? 'obrisano: ' + n(r.old_dish_name, r.old_qty) : r.dish_name !== r.old_dish_name ? n(r.old_dish_name, 1) + ' → ' + n(r.dish_name, r.qty) : esc(r.dish_name || '') + ': ' + r.old_qty + ' → ' + r.qty;
    return `<h3 class="h-sub">Izmene za ovaj dan · ${rows.length}${rows.length === 300 ? '+' : ''} <button class="linkbtn plain" data-act="log-open">Sakrij</button></h3>
      ${rows.length ? `<div class="tbl-wrap"><table class="tbl stack log-tbl"><thead><tr><th>Kada</th>${fid ? '' : '<th>Firma</th>'}<th>Ko je upisao</th><th>Za koga</th><th>Šta</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td class="nowrap">${dt(r.at)}</td>${fid ? '' : `<td>${esc((firmById(r.firm_id) || {}).name || '')}</td>`}<td>${esc(r.actor_name || 'sistem')}</td><td>${esc(r.person_name || 'bez imena')}</td><td>${what(r)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Za ovaj dan još nema izmena.</p>'}`;
  }

  function restSettings() {
    return `<div class="p-head"><div><h1>Podešavanja</h1><p>Važe za sve firme.</p></div></div>
    <div class="panel"><form class="p-form" id="setForm">
      <label>Jelo se menja do (sat, dan pre isporuke)<input name="order_cutoff_hour" type="number" min="0" max="23" value="${settings.order_cutoff_hour}"></label>
      <label>Termin dostave se menja do (sat, dan pre isporuke)<input name="slot_cutoff_hour" type="number" min="0" max="23" value="${settings.slot_cutoff_hour}"></label>
      <label>Termini dostave (jedan u redu)<textarea name="slots" rows="7">${esc(settings.slots.join('\n'))}</textarea></label>
      ${st.v8 ? `<h2 style="font-size:1.3rem;margin-top:10px">Sajt</h2>
      <label>Obaveštenje u traci na vrhu sajta (npr. praznično radno vreme)<input name="notice" maxlength="200" value="${esc(settings.notice || '')}" placeholder="prazno = nema obaveštenja"></label>
      <label>Obaveštenje se vidi zaključno sa (prazno = dok ga ne obrišete)<input name="notice_until" type="date" value="${esc(settings.notice_until || '')}"></label>
      <label class="check"><input type="checkbox" name="public_menu" ${settings.public_menu ? 'checked' : ''}> Prikaži meni ove nedelje na strani Ketering (nazivi jela, bez cena)</label>` : ''}
      <button class="btn btn-navy btn-sm" type="submit">Sačuvaj</button></form></div>
    <div class="panel">${passwordForm()}</div>`;
  }

  /* ---------- crtanje ---------- */
  function render() {
    const y = window.scrollY, wk = $('.week', P), sx = wk ? wk.scrollLeft : 0;
    const html = !me ? loginView() : me.role === 'restaurant' ? restaurantView() : me.role === 'admin' ? adminView() : employeeView();
    P.innerHTML = html;
    // Na telefonu se široke tabele slažu u kartice; svako polje dobija naziv svoje kolone.
    $$('table.stack', P).forEach(tb => { const hs = $$('thead th', tb).map(th => th.textContent.trim()); $$('tbody tr, tfoot tr', tb).forEach(tr => [...tr.children].forEach((td, i) => { if (td.colSpan === 1 && hs[i]) td.dataset.l = hs[i]; })); });
    $$('.tbl-wrap', P).forEach(w => { if (w.scrollWidth > w.clientWidth + 1) { w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Tabela koja se pomera u stranu'); } });
    const nav = $('.p-tabs', P), cur = nav && $('[aria-current="page"]', nav); if (cur) nav.scrollLeft = cur.offsetLeft - 24;
    const wk2 = $('.week', P); if (wk2) { wk2.scrollLeft = sx; const cur = $('.day[aria-pressed="true"]', wk2); if (cur && !sx) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    window.scrollTo(0, y);
    st.msg = null; st.err = null;
    clearInterval(pollTimer);
    if (me && me.role === 'restaurant' && st.tab === 'kuhinja') pollTimer = setInterval(() => { if (!document.hidden && !P.contains(document.activeElement && document.activeElement.form ? document.activeElement : null)) reload().catch(() => { }); }, 30000);
  }

  async function act(fn, okMsg) {
    if (st.busy) return;
    st.busy = true; P.setAttribute('aria-busy', 'true');
    try { const r = await fn(); if (typeof r === 'string' || okMsg) say(typeof r === 'string' ? r : okMsg); } catch (e) { say(rpcErr(e), true); }
    st.busy = false; P.removeAttribute('aria-busy');
    logCache.key = null; payCache.key = null;
    try { await loadCore(); } catch (e) { }
    render();
  }
  const rpc = async (name, args) => { const { error } = await sb.rpc(name, args); if (error) throw error; };

  /* ---------- događaji ---------- */
  P.addEventListener('click', async e => {
    const t = e.target.closest('button, a[data-act]'); if (!t) return;
    const a = t.dataset.act;
    if (t.dataset.tab) { st.loadErr = 0; st.tab = t.dataset.tab; st.firm = null; st.edit = null; st.billFirm = null; window.scrollTo(0, 0); return render(); }
    if (t.dataset.day && !a) { st.day = t.dataset.day; return render(); }
    if (t.dataset.mode) return act(() => rpc('set_firm_mode', { p_mode: t.dataset.mode }), t.dataset.mode === 'self' ? 'Sada svako bira za sebe.' : 'Sada vi poručujete za sve.');
    if (t.dataset.step) {
      const cur = bulkQty(firm.id, st.day, t.dataset.dish);
      return act(() => rpc('set_bulk_qty', { p_day: st.day, p_dish: t.dataset.dish, p_qty: Math.max(0, cur + Number(t.dataset.step)) }));
    }
    if (!a) return;
    if (a === 'logout') {
      const dv = sess && sess.device; keep(null); me = null; firm = null; Object.assign(st, { tab: null, day: null, week: 0, month: null, cred: null, open: {}, firm: null, edit: null, menuKey: null, billFirm: null }); monthCache.key = null; render();
      if (dv) fetch('/api/ulaz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: dv, logout: true }) }).catch(() => { });
      return;
    }
    if (a === 'copy') { try { await navigator.clipboard.writeText(t.dataset.text); say('Kopirano.'); } catch (x) { say('Kopiranje nije uspelo; označite tekst i kopirajte ručno.', true); } return render(); }
    if (a === 'refresh') return act(async () => { });
    if (a === 'print') return window.print();
    if (a === 'labels') { document.documentElement.classList.add('print-labels'); window.print(); return; }
    if (a === 'log-open') { st.open.log = !st.open.log; return render(); }
    if (a === 'approve') return act(() => rpc('approve_person', { p_person: t.dataset.person }), 'Nalog je odobren. Osoba sada može da poručuje.');
    if (a === 'reject') {
      const p = personById(t.dataset.person);
      if (!confirm('Odbiti prijavu: ' + p.full_name + '? Nalog se gasi i ta osoba ne može da uđe u portal.')) return;
      return act(() => api('nalog', { action: 'deactivate', person_id: p.id }), 'Prijava je odbijena.');
    }
    if (a === 'bill-open') { st.billFirm = t.dataset.firm; window.scrollTo(0, 0); return render(); }
    if (a === 'bill-close') { st.billFirm = null; return render(); }
    if (a === 'csv') return csvDownload(firmById(t.dataset.firm));
    if (a === 'lock') {
      const f = firmById(t.dataset.firm);
      if (!confirm('Zaključiti ' + MONTHS[Number(st.month.slice(5)) - 1] + ' za firmu ' + f.name + '? Iznosi se zamrzavaju, a obroci tog meseca više ne mogu da se menjaju dok mesec ne otključate.')) return;
      return act(async () => { await rpc('lock_month', { p_firm: f.id, p_month: st.month + '-01' }); monthCache.key = null; }, 'Mesec je zaključen.');
    }
    if (a === 'unlock') {
      if (!confirm('Otključati mesec? Iznosi se ponovo računaju po trenutnom popustu firme.')) return;
      return act(async () => { await rpc('unlock_month', { p_firm: t.dataset.firm, p_month: st.month + '-01' }); monthCache.key = null; }, 'Mesec je otključan.');
    }
    if (a === 'pay-del') {
      if (!confirm('Obrisati ovu uplatu?')) return;
      return act(async () => { const { error } = await sb.from('payments').delete().eq('id', t.dataset.id); if (error) throw error; }, 'Uplata je obrisana.');
    }
    if (a === 'day-close') {
      const n = sumQty(D.orders.filter(o => o.day === t.dataset.day));
      if (n && !confirm('Za taj dan već ima ' + obr(n) + '. Firme ga više neće videti u ponudi, a poručeni obroci ostaju dok ih ne obrišete. Nastaviti?')) return;
      return act(async () => { const { error } = await sb.from('closed_days').upsert({ day: t.dataset.day }); if (error) throw error; st.menuKey = null; }, 'Dan je označen kao neradan. Firme ga ne vide u ponudi.');
    }
    if (a === 'day-open') return act(async () => { const { error } = await sb.from('closed_days').delete().eq('day', t.dataset.day); if (error) throw error; st.menuKey = null; }, 'Dan je ponovo radni.');
    if (a === 'repeat-week') return act(async () => {
      const days = dayList().filter(d => orderOpen(d) && !personOrder(me.id, d)), back = d => iso(addDays(fromIso(d), -7));
      const { data: os, error } = await sb.from('orders').select('day,dish_id').eq('employee_id', me.id).in('day', days.map(back));
      if (error) throw error;
      if (!os || !os.length) throw new Error('Prošle nedelje niste imali obroke za ove dane.');
      const ds = (await sb.from('dishes').select('id,name').in('id', os.map(o => o.dish_id))).data || [];
      let n = 0, skip = 0;
      for (const d of days) {
        const o = os.find(x => x.day === back(d)); if (!o) continue;
        const nm = (ds.find(x => x.id === o.dish_id) || {}).name, x = dishesOf(d).find(y => y.name === nm);
        if (!x || clash(me, x).hard.length || leftOf(x, 0) === 0) { skip++; continue; }
        try { await rpc('set_person_order', { p_person: null, p_day: d, p_dish: x.id, p_note: '' }); n++; } catch (e) { skip++; }
      }
      if (!n) throw new Error('Nijedno jelo od prošle nedelje nije u ponudi za ove dane. Izaberite ručno.');
      return 'Upisano: ' + obr(n) + '.' + (skip ? ' Za ' + skip + (skip === 1 ? ' dan' : ' dana') + ' istog jela nema u ponudi, pa izaberite ručno.' : '') + ' Proverite izbor po danima.';
    });
    if (a === 'st') {
      const step = t.dataset.st, msg = { accept: 'Porudžbina je prihvaćena.', prep: 'Porudžbina je u pripremi.', sent: 'Porudžbina je na putu.', delivered: 'Dostava je potvrđena.', resolve: 'Problem je označen kao rešen.', undo: 'Korak je vraćen.' }[step];
      return act(() => rpc('set_day_status', { p_firm: t.dataset.firm || null, p_day: st.day, p_step: step, p_note: null }), msg);
    }
    if (a === 'st-all') {
      const ids = [...new Set(D.orders.filter(o => o.day === st.day).map(o => o.firm_id))].filter(id => dayStat(id, st.day).k === 'poslata');
      return act(async () => { for (const id of ids) await rpc('set_day_status', { p_firm: id, p_day: st.day, p_step: 'accept', p_note: null }); }, 'Sve porudžbine za ovaj dan su prihvaćene.');
    }
    if (a === 'rate-del') return act(() => rpc('rate_meal', { p_day: t.dataset.day, p_stars: null, p_comment: null }).then(() => { rateCache.key = null; }), 'Ocena je obrisana.');
    if (a === 'rr-refresh') { rrCache.key = null; return render(); }
    if (a === 'problem-open') { st.open.problem = !st.open.problem; render(); const i = $('#problemForm input', P); if (i) i.focus(); return; }
    if (a === 'seen') { localStorage.setItem('kc-seen', String(Date.now())); return render(); }
    if (a === 'no-allergy') return act(() => rpc('set_allergens', { p_person: t.dataset.person, p_allergens: [], p_note: '' }).then(() => { me.allergy_done = true; }), 'Sačuvano.');
    if (a === 'alg-edit') { st.open['alg-' + t.dataset.person] = !st.open['alg-' + t.dataset.person]; return render(); }
    if (a === 'relink') {
      const p = personById(t.dataset.person);
      return act(async () => { const r = await api('nalog', { action: 'link', person_id: p.id }); st.cred = { firm: p.firm_id || 'staff', name: p.full_name, phone: p.phone, token: r.token }; window.scrollTo(0, 0); });
    }
    if (a === 'deactivate') {
      const p = personById(t.dataset.person);
      if (!confirm('Ugasiti nalog: ' + p.full_name + '? Više ne može da se prijavi. Brišu se obroci za dane koji još nisu zaključani; dani kojima je rok prošao ostaju.')) return;
      return act(() => api('nalog', { action: 'deactivate', person_id: p.id }), 'Nalog je ugašen.');
    }
    if (a === 'delete') {
      const p = personById(t.dataset.person);
      if (!confirm('Obrisati zauvek: ' + p.full_name + '? Brišu se ime, telefon i alergeni, i nalog više ne može da se vrati. Obroci koji su već poručeni ostaju u obračunu.')) return;
      return act(() => api('nalog', { action: 'delete', person_id: p.id }), 'Lični podaci su obrisani. Obroci ostaju u obračunu.');
    }
    if (a === 'activate') return act(() => api('nalog', { action: 'activate', person_id: t.dataset.person }), 'Nalog je ponovo aktivan.');
    if (a === 'invite-toggle') return act(() => rpc('set_invite_open', { p_open: !firm.invite_open }));
    if (a === 'invite-new') { if (!confirm('Napraviti novi link? Stari link prestaje da radi.')) return; return act(() => rpc('new_invite_token'), 'Novi link je spreman.'); }
    if (a === 'firm-open') { st.firm = t.dataset.id; st.cred = null; window.scrollTo(0, 0); return render(); }
    if (a === 'firm-close') { st.firm = null; return render(); }
    if (a === 'week') { st.loadErr = 0; st.week += Number(t.dataset.d); st.edit = null; return render(); }
    if (a === 'dish-new') { st.edit = 'new-' + t.dataset.day; render(); const i = $('.dish-form input[name=name]', P); if (i) i.focus(); return; }
    if (a === 'dish-edit') { st.edit = t.dataset.id; return render(); }
    if (a === 'dish-cancel') { st.edit = null; return render(); }
    if (a === 'dish-del') {
      if (!confirm('Obrisati jelo iz menija?')) return;
      return act(async () => {
        const { error } = await sb.from('dishes').delete().eq('id', t.dataset.id);
        if (error) throw new Error(/foreign key|violates/.test(error.message) ? 'Ovo jelo je već neko poručio, pa ne može da se obriše. Možete da mu promenite naziv.' : error.message);
        st.menuKey = null;
      }, 'Jelo je obrisano.');
    }
    if (a === 'copy-week') {
      return act(async () => {
        const days = st.weekDays;
        const prevA = iso(addDays(fromIso(days[0]), -7)), prevB = iso(addDays(fromIso(days[6]), -7));
        const { data, error } = await sb.from('dishes').select('*').gte('day', prevA).lte('day', prevB);
        if (error) throw error;
        const filled = new Set(st.weekDishes.map(x => x.day));
        const rows = data.filter(x => !filled.has(iso(addDays(fromIso(x.day), 7)))).map(x => Object.assign({ day: iso(addDays(fromIso(x.day), 7)), name: x.name, description: x.description, price: x.price, tags: x.tags, sort: x.sort, allergens: x.allergens, traces: x.traces, ingredients: x.ingredients, allergens_set: x.allergens_set }, st.v8 ? { max_qty: x.max_qty } : {}));
        if (!rows.length) throw new Error(data.length ? 'Svi dani ove nedelje već imaju meni.' : 'Prethodna nedelja nema meni.');
        const r = await sb.from('dishes').insert(rows); if (r.error) throw r.error;
        st.menuKey = null;
      }, 'Meni je prepisan. Proverite cene i izmenite šta treba.');
    }
  });

  P.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'pick' && t.value) {
      const c = clash(me, dishById(t.value));
      if (c.hard.length && !confirm('Ovo jelo ' + clashText({ hard: c.hard, soft: [] }) + ', a to je na vašem spisku alergena.\n\nDa li ipak želite da ga poručite?')) return render();
    }
    if (t.name === 'pick') return act(() => rpc('set_person_order', { p_person: null, p_day: st.day, p_dish: t.value || null, p_note: ($('#myNote') || {}).value || '' }), t.value ? 'Sačuvano.' : 'Za ovaj dan ste bez obroka.');
    if (t.id === 'myNote') { const o = personOrder(me.id, st.day); if (o) return act(() => rpc('set_person_order', { p_person: null, p_day: st.day, p_dish: o.dish_id, p_note: t.value }), 'Napomena je sačuvana.'); return; }
    if (t.dataset.person && t.tagName === 'SELECT') { const o = personOrder(t.dataset.person, st.day);
      const pp = personById(t.dataset.person), cc = t.value ? clash(pp, dishById(t.value)) : { hard: [] };
      if (cc.hard.length && !confirm(pp.full_name + ': ovo jelo ' + clashText({ hard: cc.hard, soft: [] }) + ', a to je na spisku alergena te osobe.\n\nDa li ipak da ga poručim?')) return render(); return act(() => rpc('set_person_order', { p_person: t.dataset.person, p_day: st.day, p_dish: t.value || null, p_note: o ? o.note : null })); }
    if (t.dataset.qty) return act(() => rpc('set_bulk_qty', { p_day: st.day, p_dish: t.dataset.qty, p_qty: Math.max(0, Math.min(500, Math.round(Number(t.value) || 0))) }));
    if (t.id === 'slot' && t.value) return act(() => rpc('set_delivery', { p_day: st.day, p_slot: t.value }), 'Termin dostave je sačuvan.');
    if (t.id === 'defSlot' && t.value) return act(() => rpc('set_default_slot', { p_slot: t.value }), 'Sačuvano.');
    if (t.id === 'monthSel') { st.loadErr = 0; st.month = t.value; monthCache.key = null; return render(); }
  });

  P.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, fd = new FormData(f), v = k => String(fd.get(k) || '').trim();
    if (f.id === 'loginForm' || f.id === 'pinForm' || f.id === 'regForm') {
      const btn = $('button[type=submit]', f); btn.dataset.txt = btn.textContent; btn.disabled = true; btn.textContent = 'Samo trenutak…';
      try {
        const need = f.id === 'pinForm' ? Number(f.dataset.len) || 4 : 4;
        if (f.id === 'loginForm' ? !/^\d{4,6}$/.test(v('pin')) : !new RegExp('^\\d{' + need + '}$').test(v('pin'))) throw new Error(f.id === 'loginForm' ? 'PIN ima 4 cifre (nalog restorana 6).' : 'PIN ima tačno ' + (need === 6 ? '6 cifara.' : '4 cifre.'));
        if (f.id === 'pinForm' && v('pin') !== v('pin2')) throw new Error('PIN-ovi se ne poklapaju. Upišite isti PIN dva puta.');
        const r = f.id === 'pinForm' ? await api('ulaz', { t: v('t'), pin: v('pin') })
          : f.id === 'regForm' ? await api('registracija', { kod: v('kod'), full_name: v('full_name'), phone: v('phone'), pin: v('pin') })
          : await api('ulaz', { phone: v('phone'), pin: v('pin') });
        return enterWith(r);
      } catch (x) { return formErr(f, x.message); }
    }
    if (f.classList.contains('rate-form')) {
      const n = Number(fd.get('stars')) || null;
      if (!n && !v('comment')) { say('Izaberite zvezdice ili napišite komentar.', true); return render(); }
      return act(() => rpc('rate_meal', { p_day: f.dataset.day, p_stars: n, p_comment: v('comment') }).then(() => { rateCache.key = null; }), 'Hvala! Kuvar je dobio vašu ocenu.');
    }
    if (f.id === 'payForm') {
      const amt = Math.round(Number(v('amount')) || 0);
      if (!amt) { say('Upišite iznos uplate.', true); return render(); }
      return act(async () => { const { error } = await sb.from('payments').insert({ firm_id: f.dataset.firm, paid_on: v('paid_on') || todayIso(), amount: amt, note: v('note') || null, created_by: me.id }); if (error) throw error; }, 'Uplata je upisana.');
    }
    if (f.id === 'problemForm') return act(async () => { await rpc('set_day_status', { p_firm: null, p_day: st.day, p_step: 'problem', p_note: v('note') }); st.open.problem = false; }, 'Restoran je dobio vašu poruku.');
    if (f.classList.contains('alg-form')) {
      const pid = f.dataset.person;
      return act(async () => {
        await rpc('set_allergens', { p_person: pid, p_allergens: fd.getAll('a'), p_note: v('note') });
        if (pid === me.id) { me.allergy_done = true; me.allergens = fd.getAll('a'); me.allergy_note = v('note'); }
        st.open['alg-' + pid] = false;
      }, 'Alergeni su sačuvani.');
    }
    if (f.id === 'addPerson') {
      return act(async () => {
        const r = await api('nalog', { action: 'create', full_name: v('full_name'), phone: v('phone'), role: v('role'), firm_id: f.dataset.firm });
        st.cred = { firm: f.dataset.firm, name: v('full_name'), phone: normPhone(v('phone')), token: r.token };
      });
    }
    if (f.id === 'addStaff') {
      return act(async () => {
        const r = await api('nalog', { action: 'create', full_name: v('full_name'), phone: v('phone'), role: 'restaurant' });
        st.cred = { firm: 'staff', name: v('full_name'), phone: normPhone(v('phone')), token: r.token };
      });
    }
    if (f.id === 'firmForm') {
      const row = { name: v('name'), address: v('address') || null, contact: v('contact') || null, payment: v('payment'), discount_pct: Math.max(0, Math.min(50, Number(v('discount_pct')) || 0)), payment_days: Math.max(0, Math.min(120, Math.round(Number(v('payment_days')) || 0))) };
      if (!st.notesTable) row.note = v('note') || null;   // stara kolona, dok db/005 nije pokrenut
      if (f.dataset.id) row.active = fd.get('active') === 'on';
      return act(async () => {
        const q = f.dataset.id ? sb.from('firms').update(row).eq('id', f.dataset.id) : sb.from('firms').insert(row).select().single();
        const { data, error } = await q; if (error) throw error;
        const fid = f.dataset.id || (data && data.id);
        if (st.notesTable && fid) { const n = await sb.from('firm_private').upsert({ firm_id: fid, note: v('note') || null, updated_at: new Date().toISOString() }); if (n.error) throw n.error; }
        if (!f.dataset.id && data) { st.firm = data.id; st.cred = null; }
      }, f.dataset.id ? 'Sačuvano.' : 'Firma je napravljena. Sada dodajte njenog administratora.');
    }
    if (f.classList.contains('dish-form')) {
      const row = { day: f.dataset.day, name: v('name'), description: v('description') || null, price: Math.max(0, Math.round(Number(v('price')) || 0)), tags: fd.getAll('t'), allergens: fd.getAll('al'), traces: fd.getAll('tr').filter(k => !fd.getAll('al').includes(k)), ingredients: v('ingredients') || null, allergens_set: true };
      if (st.v8) row.max_qty = Number(v('max_qty')) > 0 ? Math.round(Number(v('max_qty'))) : null;
      return act(async () => {
        const q = f.dataset.id ? sb.from('dishes').update(row).eq('id', f.dataset.id) : sb.from('dishes').insert(Object.assign(row, { sort: st.weekDishes.filter(x => x.day === row.day).length }));
        const { error } = await q; if (error) throw error;
        st.edit = null; st.menuKey = null;
      }, 'Jelo je sačuvano.');
    }
    if (f.id === 'setForm') {
      const slots = String(fd.get('slots')).split('\n').map(s => s.trim()).filter(Boolean);
      return act(async () => {
        const { error } = await sb.from('settings').update(Object.assign({ order_cutoff_hour: Number(v('order_cutoff_hour')), slot_cutoff_hour: Number(v('slot_cutoff_hour')), slots, updated_at: new Date().toISOString() },
          st.v8 ? { notice: v('notice') || null, notice_until: v('notice_until') || null, public_menu: fd.get('public_menu') === 'on' } : {})).eq('id', 1);
        if (error) throw error;
      }, 'Podešavanja su sačuvana.');
    }
  });

  window.addEventListener('afterprint', () => document.documentElement.classList.remove('print-labels'));

  /* ---------- početak ---------- */
  async function start() {
    const uid = (await token()) && userId();
    if (!uid) { me = null; return render(); }
    const { data: p, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error || !p || !p.active) {
      if (!error) keep(null);
      me = null;
      say(error ? 'Ne mogu da učitam nalog. Proverite internet i osvežite stranicu.' : 'Ovaj nalog nije aktivan. Javite se administratoru firme.', true);
      return render();
    }
    me = p;
    P.innerHTML = shell(main('<p>Učitavam…</p>'));
    try { await loadCore(); } catch (e) { say(rpcErr(e), true); }
    render();
  }

  (async function boot() {
    P.innerHTML = '<p style="padding:40px 24px">Učitavam…</p>';
    let cfg;
    try { cfg = await (await fetch('/api/config')).json(); if (!cfg.url) throw new Error(cfg.error); }
    catch (e) { P.innerHTML = shell('<div class="login"><h1>Portal trenutno ne radi</h1><p class="lead">Pokušajte malo kasnije ili nas pozovite na 063 457 966.</p></div>'); return; }
    // Baza dobija našu propusnicu; kad nema prijave, ide javni ključ (koji ne vidi ništa).
    sb = window.supabase.createClient(cfg.url, cfg.key, { accessToken: async () => (await token()) || cfg.key });
    try { localStorage.removeItem('kc-portal'); } catch (e) { }
    const u = location.hash.match(/^#ulaz\/([\w-]+)/);
    if (u) { keep(null); return pinView(u[1]); }
    const m = location.hash.match(/^#poziv\/([\w-]+)/);
    if (m) {
      if (!sess) return registerView(m[1]);
      history.replaceState(null, '', '/portal');
    }
    start();
  })();
})();
