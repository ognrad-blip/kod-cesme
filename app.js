/* Kod Česme: javni sajt (sve stranice) + portal za firme (samo početna; prototip, podaci se čuvaju u pregledaču) */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rsd = n => n.toLocaleString('sr-Latn-RS') + ' RSD';
  const num = n => n.toLocaleString('sr-Latn-RS');
  const DAYS = ['Nedelja', 'Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota'];
  const DSHORT = ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'];
  const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const longDate = d => DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = new Date();

  /* ---------- Podešavanja koja se popunjavaju kad stignu podaci ---------- */
  /* Dnevni meni restorana za početnu ("Danas kuvamo"). Ključ je dan u nedelji (1 = ponedeljak ... 6 = subota).
     Primer jednog dana:  1: [{ n: 'Naziv jela', d: 'Kratak opis', p: 690 }, ...]
     Dok je prazno, na početnoj stoji listić "Iz našeg jelovnika". */
  const DNEVNI = {};
  /* Ključ servisa za slanje formi (Web3Forms). Dok je prazan, forma otvara mejl program posetioca sa popunjenom porukom. */
  const FORM_KEY = '';
  const MAIL = 'restorankodcesme@gmail.com';

  /* stari linkovi #meni i #ketering vode na nove adrese */
  const OLD = { '#meni': '/jelovnik', '#ketering': '/ketering' };
  if (OLD[location.hash] && location.pathname === '/') { location.replace(OLD[location.hash]); return; }

  /* ---------- Javni sajt ---------- */
  (function openNow() {
    const el = $('#openNow'); if (!el) return;
    const h = { 0: null, 1: [8, 21], 2: [8, 21], 3: [8, 21], 4: [8, 21], 5: [8, 22], 6: [9, 22] }[now.getDay()];
    const t = now.getHours() + now.getMinutes() / 60;
    let txt;
    if (!h) txt = 'Nedeljom ne radimo';
    else if (t >= h[0] && t < h[1]) txt = '<b>Otvoreno</b> danas do ' + h[1] + ':00';
    else txt = 'Danas radimo ' + String(h[0]).padStart(2, '0') + ':00–' + h[1] + ':00';
    el.innerHTML = txt;
  })();
  (function today() {
    const list = $('#todayList'), m = DNEVNI[now.getDay()];
    if (!list || !m || !m.length) return;
    $('#todayTitle').textContent = 'Danas kuvamo';
    const d = $('#todayDate'); d.textContent = longDate(now); d.hidden = false;
    list.innerHTML = m.map(x => `<li><span class="n">${esc(x.n)}</span>${x.d ? `<span class="d">${esc(x.d)}</span>` : ''}<span class="p">${num(x.p)}</span></li>`).join('');
  })();
  (function plateTilt() {
    if (reduced) return;
    $$('img.cut').forEach(img => {
      const zone = img.closest('figure, .split') || img;
      zone.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        const r = img.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2)));
        const y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2)));
        img.style.setProperty('--ry', (x * 22).toFixed(1) + 'deg');
        img.style.setProperty('--rx', (-y * 18).toFixed(1) + 'deg');
        img.style.setProperty('--sx', (-x * 22).toFixed(0) + 'px');
        img.style.setProperty('--sy', (-y * 14).toFixed(0) + 'px');
        img.classList.add('tilting');
      });
      zone.addEventListener('pointerleave', () => img.classList.remove('tilting'));
    });
  })();
  (function reveal() {
    const els = $$('.reveal');
    if (!els.length || reduced || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('anim');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      e.target.classList.add('in'); io.unobserve(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((el, i) => { el.style.transitionDelay = (i % 4) * 90 + 'ms'; io.observe(el); });
  })();
  (function heroIntro() {
    const h = $('.hero h1'); if (!h || reduced) return;
    const text = h.textContent.trim();
    h.setAttribute('aria-label', text);
    h.innerHTML = text.split(/\s+/).map(w => '<span class="w" aria-hidden="true"><span>' + w + '</span></span>').join(' ');
    const tops = [];
    $$('.w', h).forEach(w => {
      if (!tops.includes(w.offsetTop)) tops.push(w.offsetTop);
      w.firstChild.style.animationDelay = (0.1 + tops.indexOf(w.offsetTop) * 0.16) + 's';
    });
    h.classList.add('split');
  })();
  (function heroSlides() {
    const box = $('#heroSlides'); if (!box || reduced) return;
    const imgs = $$('img', box), cap = $('#heroCap');
    /* ostale slike se učitavaju tek pred svoju smenu */
    const load = im => { if (!im.dataset.src) return; im.sizes = im.sizes || '500px'; im.srcset = im.dataset.srcset; im.src = im.dataset.src; delete im.dataset.src; };
    let i = 0;
    setTimeout(() => load(imgs[1]), 2200);
    setInterval(() => {
      if (document.hidden) return;
      const next = imgs[(i + 1) % imgs.length];
      load(next);
      if (!next.complete || !next.naturalWidth) return;   /* sačekaj da stigne, bez praznog kruga */
      const prev = imgs[i];
      prev.classList.remove('on', 'first');
      prev.classList.add('out');
      setTimeout(() => prev.classList.remove('out'), 1300);
      i = (i + 1) % imgs.length;
      next.classList.add('on');
      load(imgs[(i + 1) % imgs.length]);
      cap.classList.add('swap');
      setTimeout(() => { cap.textContent = next.dataset.cap; cap.classList.remove('swap'); }, 350);
    }, 4000);
  })();
  (function nav() {
    const btn = $('#menuBtn'), nav = $('#nav'); if (!btn) return;
    const set = open => {
      nav.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open);
      btn.setAttribute('aria-label', open ? 'Zatvori navigaciju' : 'Otvori navigaciju');
    };
    btn.addEventListener('click', () => set(!nav.classList.contains('open')));
    nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  })();
  (function cats() {
    const row = $('.cats-row'); if (!row || !('IntersectionObserver' in window)) return;
    const links = $$('a', row);
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => {
        const on = a.getAttribute('href') === '#' + e.target.id;
        a.classList.toggle('on', on);
        if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: a.offsetLeft - 16, behavior: reduced ? 'auto' : 'smooth' });
      });
    }), { rootMargin: '-25% 0px -65% 0px' });
    $$('.menu-sec').forEach(s => io.observe(s));
  })();
  (function forms() {
    const d = $('#rDatum'); if (d) d.min = iso(now);
    $$('form[data-subject]').forEach(f => {
      const msg = $('.form-msg', f), btn = $('button[type=submit]', f);
      const say = (text, kind) => { msg.hidden = false; msg.textContent = text; msg.className = 'form-msg ' + kind; };
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const fields = $$('input, textarea', f);
        let first = null;
        fields.forEach(el => {
          const bad = !el.checkValidity();
          el.setAttribute('aria-invalid', bad);
          if (bad && !first) first = el;
        });
        if (first) {
          say('Proverite označena polja: ' + fields.filter(el => !el.checkValidity()).map(el => el.name.toLowerCase()).join(', ') + '.', 'err');
          first.focus();
          return;
        }
        const pairs = fields.filter(el => el.value.trim()).map(el => [el.name, el.value.trim()]);
        const subject = f.dataset.subject + (pairs[0] ? ': ' + pairs[0][1] : '');
        if (!FORM_KEY) {
          const body = pairs.map(p => p[0] + ': ' + p[1]).join('\n');
          location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
          say('Otvorili smo vaš program za mejl sa popunjenom porukom. Upit je poslat tek kad tamo pritisnete „Pošalji“. Ako se ništa nije otvorilo, pozovite 063 457 966.', 'ok');
          return;
        }
        btn.disabled = true;
        try {
          const data = { access_key: FORM_KEY, subject, from_name: 'Sajt Kod Česme' };
          pairs.forEach(p => { data[p[0]] = p[1]; });
          const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
          const j = await r.json();
          if (!r.ok || !j.success) throw new Error('send');
          f.reset();
          say('Upit je poslat. Javićemo vam se na kontakt koji ste ostavili.', 'ok');
        } catch (err) {
          say('Upit nije poslat. Pokušajte ponovo ili nas pozovite na 063 457 966.', 'err');
        }
        btn.disabled = false;
      });
      f.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) e.target.setAttribute('aria-invalid', 'false'); });
    });
  })();

  /* ---------- Portal postoji samo na početnoj ---------- */
  if (!$('#portal')) return;

  /* ---------- Nedeljni meni portala (primer za prototip) ---------- */
  const D = (id, name, desc, price, tags) => ({ id, name, desc, price, tags: tags || [] });
  const MENU = {
    1: [D('pas', 'Pasulj sa kobasicom', 'Kuvan na tihoj vatri, domaća kobasica', 690), D('med', 'Pileći medaljoni', 'U sosu od pršute i pečuraka, pire', 790, ['rec']), D('pap', 'Punjene paprike', 'Mleveno meso i pirinač, paradajz sos', 720), D('pre', 'Prebranac', 'Zapečen pasulj sa lukom', 590, ['posno'])],
    2: [D('sar', 'Sarma', 'Kiseli kupus, mešano meso, suva rebra', 750, ['rec']), D('cev', 'Ćevapi u kajmak sosu', 'Sa pečenim krompirom', 820), D('ppa', 'Pileći paprikaš', 'Sa noklicama', 690), D('djv', 'Đuveč sa povrćem', 'Paprika, patlidžan, tikvica, pirinač', 590, ['posno'])],
    3: [D('gul', 'Goveđi gulaš', 'Sa pire krompirom', 820), D('rol', 'Zlatiborski rol', 'Punjeni rolovani svinjski šol sa pire krompirom u sosu od kajmaka', 990, ['rec']), D('mus', 'Musaka od krompira', 'Zapečena, sa kiselim mlekom', 690), D('psr', 'Posna sarma', 'Sa pirinčem i orasima', 620, ['posno'])],
    4: [D('pod', 'Podvarak sa svinjetinom', 'Kupus iz rerne, pečenje', 760), D('bat', 'Pileći batak iz rerne', 'Sa mladim krompirom', 720), D('gra', 'Grašak sa junetinom', 'Šargarepa, mirođija', 740), D('kro', 'Krompir paprikaš', 'Posan, sa dimljenom paprikom', 560, ['posno'])],
    5: [D('pst', 'Pastrmka na žaru', 'Blitva sa krompirom, limun', 890, ['posno', 'rec']), D('svk', 'Svadbarski kupus', 'Tri vrste mesa, zemljani lonac', 790), D('cuf', 'Ćufte u paradajz sosu', 'Sa pire krompirom', 720), D('pre', 'Prebranac', 'Zapečen pasulj sa lukom', 590, ['posno'])],
    6: [D('tel', 'Teleća čorba i pita', 'Čorba, parče domaće pite sa sirom', 690), D('ros', 'Mešano meso sa roštilja', 'Ćevapi, kobasica, pileći file', 920, ['rec']), D('fil', 'Pileći file na žaru', 'Grilovano povrće', 760), D('ppp', 'Posne punjene paprike', 'Pirinač i povrće', 590, ['posno'])]
  };
  const menuFor = d => MENU[d.getDay()] || [];
  const tagHtml = t => t.map(x => x === 'posno' ? '<span class="tag">Posno</span>' : '<span class="tag rec">Preporuka</span>').join('');

  /* ---------- Ruter: sajt ili portal ---------- */
  function route() {
    const h = location.hash.replace('#', '');
    const isPortal = h === 'portal';
    const was = !$('#portal').hidden;
    $('#site').hidden = isPortal;
    $('#portal').hidden = !isPortal;
    document.body.classList.toggle('public', !isPortal);
    if (isPortal) { renderPortal(); window.scrollTo(0, 0); }
    else if (was) {
      const el = h && document.getElementById(h);
      if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    }
  }
  window.addEventListener('hashchange', route);

  /* ---------- Portal: stanje ---------- */
  const KEY = 'kc-portal-v1';
  const SLOTS = ['11:00–11:30', '11:30–12:00', '12:00–12:30', '12:30–13:00', '13:00–13:30'];
  const MIN_MEALS = 5;
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayList = [];
  for (let i = 0; i <= 7; i++) { const d = addDays(today0, i); if (d.getDay() !== 0) dayList.push(iso(d)); }
  const cutoff = ds => { const d = fromIso(ds); d.setHours(12, 0, 0, 0); return addDays(d, -1); };
  const locked = ds => new Date() >= cutoff(ds);
  const cutoffText = ds => { const c = cutoff(ds); return DAYS[c.getDay()].toLowerCase() + ' ' + c.getDate() + '. ' + MONTHS[c.getMonth()] + ' u 12:00'; };

  function seed() {
    const emps = ['Jelena S.', 'Marko P.', 'Ana D.', 'Nikola T.', 'Ivana M.', 'Stefan J.', 'Milica R.', 'Dušan K.'].map((name, i) => ({ id: 'e' + (i + 1), name }));
    const orders = {};
    dayList.slice(0, 4).forEach((ds, di) => {
      const m = menuFor(fromIso(ds)); const o = { emp: {}, qty: {}, note: {} };
      emps.forEach((e, i) => { if ((i + di) % 5 !== 4) o.emp[e.id] = m[(i * 3 + di) % m.length].id; });
      if (di === 0) o.note.e3 = 'Bez luka';
      orders[ds] = o;
    });
    return { firm: 'Vaša firma d.o.o.', mode: 'self', slot: SLOTS[2], emps, me: 'e1', orders, nextId: 9 };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || !S.emps) S = seed();
  let role = null, sel = dayList.find(d => !locked(d)) || dayList[0], justSaved = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } justSaved = true; };
  const ord = ds => S.orders[ds] || (S.orders[ds] = { emp: {}, qty: {}, note: {} });
  const empCount = (ds, id) => S.mode === 'self' ? S.emps.filter(e => ord(ds).emp[e.id] === id).length : 0;
  const total = (ds, id) => empCount(ds, id) + (ord(ds).qty[id] || 0);
  const dayTotal = ds => menuFor(fromIso(ds)).reduce((a, x) => a + total(ds, x.id), 0);
  const dayAmount = ds => menuFor(fromIso(ds)).reduce((a, x) => a + total(ds, x.id) * x.price, 0);

  /* druge firme (primer) za pregled kuhinje */
  const OTHERS = [{ name: 'Primer Metal d.o.o.', addr: 'Bela Zemlja', slot: SLOTS[1] }, { name: 'Primer Plast d.o.o.', addr: 'Sevojno', slot: SLOTS[3] }];
  const otherQty = (fi, ds, di) => { let h = 7 + fi * 31 + di * 17; for (const c of ds) h = (h * 33 + c.charCodeAt(0)) % 9973; return (h % 7) + (fi === 0 ? 3 : 1); };

  /* ---------- Portal: prikaz ---------- */
  const P = $('#portal');
  function shell(inner, who) {
    return `<div class="demo-strip"><div class="wrap">Probna verzija portala. Podaci su primer i čuvaju se samo u ovom pregledaču.</div></div>
    <header class="p-top on-dark"><div class="wrap">
      <a class="brand" href="#pocetna"><img src="/img/logo-96.webp" width="40" height="40" alt=""> Kod Česme <span style="opacity:.75;font-family:var(--body);font-size:.95rem;letter-spacing:.02em;text-transform:none;color:#fff">· portal za firme</span></a>
      ${who ? `<span class="who">${who}</span><button class="btn btn-ghost btn-sm" data-act="logout">Odjava</button>` : `<a class="btn btn-ghost btn-sm" href="#pocetna">Nazad na sajt</a>`}
    </div></header>${inner}`;
  }
  function weekStrip(info) {
    return `<div class="week" role="group" aria-label="Dani isporuke">${dayList.map(ds => {
      const d = fromIso(ds), lk = locked(ds), i = info(ds);
      return `<button class="day" data-day="${ds}" aria-pressed="${ds === sel}">
        <span class="dn">${ds === dayList[0] && iso(today0) === ds ? 'Danas' : DSHORT[d.getDay()]}</span>
        <span class="dd">${d.getDate()}. ${MONTHS[d.getMonth()].slice(0, 3)}</span>
        <span class="ds"><i class="dot ${lk ? 'lock' : (i.n ? '' : 'none')}"></i>${i.text}</span></button>`;
    }).join('')}</div>`;
  }
  const statusPill = ds => locked(ds)
    ? `<span class="pill lock">Zaključano</span>`
    : `<span class="pill">Otvoreno do: ${cutoffText(ds)}</span>`;
  const stepper = (ds, id, dis) => { const q = ord(ds).qty[id] || 0; return `<span class="step"><button data-step="-1" data-dish="${id}" aria-label="Manje" ${dis || q === 0 ? 'disabled' : ''}>−</button><output>${q}</output><button data-step="1" data-dish="${id}" aria-label="Više" ${dis ? 'disabled' : ''}>+</button></span>`; };

  function loginView() {
    return shell(`<div class="login">
      <h1>Prijava za firme</h1>
      <p class="lead">Na pravom portalu prijavljujete se mejlom i lozinkom koje dobijate od restorana. Ovde izaberite ulogu i isprobajte kako sve radi.</p>
      <div class="roles">
        <button class="role" data-role="admin"><b>Administrator firme</b><span>Poručuje za sve ili prati šta su zaposleni izabrali, bira termin dostave i vidi mesečni trošak.</span><em>Uđi kao administrator</em></button>
        <button class="role" data-role="emp"><b>Zaposleni</b><span>Bira svoj obrok za svaki dan u narednih sedam dana i dodaje napomenu.</span><em>Uđi kao zaposleni</em></button>
        <button class="role" data-role="kitchen"><b>Restoran</b><span>Vidi koliko čega treba skuvati za svaki dan i šta ide kojoj firmi.</span><em>Uđi kao restoran</em></button>
      </div></div>`);
  }

  function adminView() {
    const d = fromIso(sel), m = menuFor(d), lk = locked(sel), o = ord(sel), self = S.mode === 'self';
    const tot = dayTotal(sel), amt = dayAmount(sel);
    const monthKeys = Object.keys(S.orders).filter(k => k.slice(0, 7) === iso(today0).slice(0, 7));
    const mMeals = monthKeys.reduce((a, k) => a + dayTotal(k), 0), mAmt = monthKeys.reduce((a, k) => a + dayAmount(k), 0);
    const missing = self ? S.emps.filter(e => !o.emp[e.id]).length : 0;
    return shell(`<main class="p-main"><div class="wrap">
      <div class="p-head">
        <div><h1>${esc(S.firm)}</h1><p>Poručujete za narednih sedam dana. Svaki dan se zaključava 24 sata pre isporuke.</p></div>
        <div class="controls">
          <div class="seg" role="group" aria-label="Način poručivanja">
            <button data-mode="self" aria-pressed="${self}">Svako bira za sebe</button>
            <button data-mode="admin" aria-pressed="${!self}">Poručujem ja za sve</button>
          </div>
          <label for="slot">Dostava <select id="slot">${SLOTS.map(s => `<option ${s === S.slot ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        </div>
      </div>
      ${weekStrip(ds => { const n = dayTotal(ds); return { n, text: n ? n + ' obroka' : (locked(ds) ? 'Bez porudžbine' : 'Nije poručeno') }; })}
      <div class="panel">
        <div class="panel-head"><h2>${longDate(d)}</h2>${statusPill(sel)}</div>
        <p class="note">${lk ? 'Rok je prošao. Ovo je konačna porudžbina za ovaj dan.' : (self ? 'Zaposleni biraju sami. Vi možete da izaberete umesto njih i da dodate obroke za goste.' : 'Unesite koliko kog jela želite. Sve što je upisano do roka važi kao porudžbina.')}</p>
        <ul class="rows">${m.map(x => `<li>
          <div><span class="n">${x.name}${tagHtml(x.tags)}</span><div class="d">${x.desc}</div></div>
          <span class="p">${rsd(x.price)}</span>
          <div>${stepper(sel, x.id, lk)}${self ? `<div class="sub">Zaposleni: ${empCount(sel, x.id)} · ukupno ${total(sel, x.id)}</div>` : ''}</div></li>`).join('')}</ul>
        ${self ? `<h3 class="h-sub">Izbor zaposlenih${missing && !lk ? ` · ${missing} još nije izabralo` : ''}</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Zaposleni</th><th>Jelo</th><th>Napomena</th></tr></thead><tbody>
        ${S.emps.map(e => `<tr><td>${esc(e.name)}</td><td><select data-emp="${e.id}" aria-label="Jelo za ${esc(e.name)}" ${lk ? 'disabled' : ''}><option value="">Bez obroka</option>${m.map(x => `<option value="${x.id}" ${o.emp[e.id] === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select></td><td>${esc(o.note[e.id] || '')}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
        <div class="sum"><div><span>Ukupno za ovaj dan</span><b>${tot} obroka</b></div><div><span>Iznos</span><b>${rsd(amt)}</b></div><div><span>Termin dostave</span><b>${S.slot}</b></div></div>
        ${tot > 0 && tot < MIN_MEALS ? `<p class="warnmsg">Najmanja porudžbina za dostavu je ${MIN_MEALS} obroka. Dodajte još ${MIN_MEALS - tot}.</p>` : ''}
        ${justSaved ? '<p class="saved" role="status" style="margin-top:10px">Sačuvano</p>' : ''}
      </div>
      <div class="grid2">
        <div class="panel"><h2 style="font-size:1.3rem">Zaposleni</h2>
          <p class="note">Svako sa spiska dobija svoj nalog za poručivanje.</p>
          <div class="tbl-wrap"><table class="tbl"><tbody>${S.emps.map(e => `<tr><td>${esc(e.name)}</td><td class="num"><button class="linkbtn" data-del="${e.id}">Ukloni</button></td></tr>`).join('')}</tbody></table></div>
          <form class="addrow" id="addEmp"><input id="newEmp" placeholder="Ime i prezime" aria-label="Ime i prezime novog zaposlenog"><button class="btn btn-navy btn-sm" type="submit">Dodaj</button></form>
        </div>
        <div class="panel"><h2 style="font-size:1.3rem">${MONTHS[today0.getMonth()][0].toUpperCase() + MONTHS[today0.getMonth()].slice(1)} do sada</h2>
          <div class="sum" style="border-top:0;margin-top:8px;padding-top:0"><div><span>Obroka</span><b>${mMeals}</b></div><div><span>Za fakturu</span><b>${rsd(mAmt)}</b></div></div>
          <p class="note" style="margin-top:14px">Faktura stiže prvog radnog dana narednog meseca, sa spiskom obroka po danu.</p>
        </div>
      </div>
    </div></main>`, 'Administrator · ' + esc(S.firm));
  }

  function empView() {
    const me = S.emps.find(e => e.id === S.me) || S.emps[0];
    if (!me) return shell(`<main class="p-main"><div class="wrap"><div class="panel"><p>Firma još nema nijednog zaposlenog na spisku.</p></div></div></main>`, 'Zaposleni');
    const d = fromIso(sel), m = menuFor(d), lk = locked(sel), o = ord(sel), adminMode = S.mode !== 'self', dis = lk || adminMode;
    const mine = o.emp[me.id] || '';
    return shell(`<main class="p-main"><div class="wrap" style="max-width:820px">
      <div class="p-head"><div><h1>Dobar dan, ${esc(me.name.split(' ')[0])}</h1><p>${adminMode ? 'U vašoj firmi obroke poručuje administrator.' : 'Izaberite ručak za dane koji su otvoreni. Izbor možete da menjate do zaključavanja.'}</p></div></div>
      ${weekStrip(ds => { const c = ord(ds).emp[me.id]; const x = menuFor(fromIso(ds)).find(y => y.id === c); return { n: x ? 1 : 0, text: x ? 'Izabrano' : (locked(ds) ? 'Bez obroka' : 'Izaberite') }; })}
      <div class="panel">
        <div class="panel-head"><h2>${longDate(d)}</h2>${statusPill(sel)}</div>
        <div class="choice" role="radiogroup" aria-label="Jelo za ${longDate(d)}">
          ${m.map(x => `<label><input type="radio" name="pick" value="${x.id}" ${mine === x.id ? 'checked' : ''} ${dis ? 'disabled' : ''}><span class="n">${x.name}${tagHtml(x.tags)}</span><span class="p">${rsd(x.price)}</span><span class="d">${x.desc}</span></label>`).join('')}
          <label><input type="radio" name="pick" value="" ${mine === '' ? 'checked' : ''} ${dis ? 'disabled' : ''}><span class="n">Bez obroka ovog dana</span><span class="p"></span></label>
        </div>
        <label for="myNote" style="display:grid;gap:6px;margin-top:18px;font-size:.88rem;font-weight:600">Napomena za kuhinju
          <input id="myNote" value="${esc(o.note[me.id] || '')}" placeholder="Na primer: bez luka" ${dis ? 'disabled' : ''}></label>
        ${justSaved ? '<p class="saved" role="status" style="margin-top:12px">Sačuvano</p>' : ''}
      </div></div></main>`, esc(me.name) + ' · ' + esc(S.firm));
  }

  function kitchenView() {
    const d = fromIso(sel), m = menuFor(d), lk = locked(sel);
    const firms = [{ name: S.firm, addr: 'Užice', slot: S.slot, q: m.map(x => total(sel, x.id)) }]
      .concat(OTHERS.map((f, fi) => ({ ...f, q: m.map((x, di) => otherQty(fi, sel, di)) })));
    const colTot = m.map((x, i) => firms.reduce((a, f) => a + f.q[i], 0));
    const all = colTot.reduce((a, b) => a + b, 0);
    const notes = S.emps.filter(e => ord(sel).note[e.id] && ord(sel).emp[e.id]).map(e => `${esc(S.firm)}, ${esc(e.name)}: ${esc(ord(sel).note[e.id])}`);
    return shell(`<main class="p-main"><div class="wrap">
      <div class="p-head"><div><h1>Kuhinja</h1><p>Zbir svih porudžbina po danu. Zaključani dani su konačni i spremni za nabavku.</p></div></div>
      ${weekStrip(ds => { const mm = menuFor(fromIso(ds)); const n = dayTotal(ds) + OTHERS.reduce((a, f, fi) => a + mm.reduce((b, x, di) => b + otherQty(fi, ds, di), 0), 0); return { n, text: n + ' obroka' }; })}
      <div class="panel">
        <div class="panel-head"><h2>${longDate(d)}</h2>${lk ? '<span class="pill lock">Konačno</span>' : `<span class="pill">Još se menja do: ${cutoffText(sel)}</span>`}</div>
        <h3 class="h-sub" style="margin-top:14px">Koliko čega kuvamo</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Jelo</th>${firms.map(f => `<th class="num">${esc(f.name)}</th>`).join('')}<th class="num">Ukupno</th></tr></thead>
        <tbody>${m.map((x, i) => `<tr><td>${x.name}</td>${firms.map(f => `<td class="num">${f.q[i] || '·'}</td>`).join('')}<td class="num"><b>${colTot[i]}</b></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Ukupno obroka</td>${firms.map(f => `<td class="num">${f.q.reduce((a, b) => a + b, 0)}</td>`).join('')}<td class="num">${all}</td></tr></tfoot></table></div>
        <h3 class="h-sub">Dostava</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Termin</th><th>Firma</th><th>Lokacija</th><th class="num">Obroka</th></tr></thead>
        <tbody>${firms.slice().sort((a, b) => a.slot.localeCompare(b.slot)).map(f => `<tr><td>${f.slot}</td><td>${esc(f.name)}</td><td>${f.addr}</td><td class="num">${f.q.reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</tbody></table></div>
        ${notes.length ? `<h3 class="h-sub">Napomene</h3><ul style="margin:10px 0 0;padding-left:20px">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : ''}
      </div></div></main>`, 'Restoran Kod Česme');
  }

  function renderPortal() {
    const y = window.scrollY, wk = $('.week', P), sx = wk ? wk.scrollLeft : 0;
    P.innerHTML = role === 'admin' ? adminView() : role === 'emp' ? empView() : role === 'kitchen' ? kitchenView() : loginView();
    justSaved = false;
    const wk2 = $('.week', P); if (wk2) wk2.scrollLeft = sx;
    window.scrollTo(0, y);
  }

  P.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.role) { role = t.dataset.role; window.scrollTo(0, 0); }
    else if (t.dataset.act === 'logout') { role = null; window.scrollTo(0, 0); }
    else if (t.dataset.day) sel = t.dataset.day;
    else if (t.dataset.mode) { S.mode = t.dataset.mode; save(); }
    else if (t.dataset.step) { if (locked(sel)) return; const q = ord(sel).qty, id = t.dataset.dish; q[id] = Math.max(0, (q[id] || 0) + Number(t.dataset.step)); save(); }
    else if (t.dataset.del) { S.emps = S.emps.filter(x => x.id !== t.dataset.del); if (S.me === t.dataset.del) S.me = S.emps[0] && S.emps[0].id; save(); }
    else return;
    renderPortal();
  });
  P.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'slot') S.slot = t.value;
    else if (t.dataset.emp) { if (locked(sel)) return; if (t.value) ord(sel).emp[t.dataset.emp] = t.value; else delete ord(sel).emp[t.dataset.emp]; }
    else if (t.name === 'pick') { if (locked(sel)) return; if (t.value) ord(sel).emp[S.me] = t.value; else delete ord(sel).emp[S.me]; }
    else if (t.id === 'myNote') { if (locked(sel)) return; ord(sel).note[S.me] = t.value.trim().slice(0, 120); }
    else return;
    save(); renderPortal();
  });
  P.addEventListener('submit', e => {
    if (e.target.id !== 'addEmp') return;
    e.preventDefault();
    const name = $('#newEmp').value.trim().slice(0, 60);
    if (!name) return;
    S.emps.push({ id: 'e' + (S.nextId++), name }); save(); renderPortal();
    const i = $('#newEmp'); if (i) i.focus();
  });

  route();
})();
