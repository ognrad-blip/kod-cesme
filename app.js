/* Kod Česme: javni sajt (sve stranice). Portal za firme je zaseban: /portal (portal.js). */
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
  /* Radno vreme po danu u nedelji (0 = nedelja): [od, do] */
  const HOURS = { 0: null, 1: [8, 21], 2: [8, 21], 3: [8, 21], 4: [8, 21], 5: [8, 22], 6: [9, 22] };
  const hh = n => String(n).padStart(2, '0') + ':00';

  /* ---------- Podešavanja koja se popunjavaju kad stignu podaci ---------- */
  /* Dnevni meni restorana za početnu ("Danas kuvamo"). Ključ je dan u nedelji (1 = ponedeljak ... 6 = subota).
     Primer jednog dana:  1: [{ n: 'Naziv jela', d: 'Kratak opis', p: 690 }, ...]
     Dok je prazno, na početnoj stoji listić "Iz našeg jelovnika". */
  const DNEVNI = {};
  /* Ključ servisa za slanje formi (Web3Forms). Dok je prazan, forma otvara mejl program posetioca sa popunjenom porukom. */
  const FORM_KEY = '';
  const MAIL = 'restorankodcesme@gmail.com';

  /* stari linkovi #meni i #ketering vode na nove adrese */
  const OLD = { '#meni': '/jelovnik', '#ketering': '/ketering', '#portal': '/portal' };
  if (OLD[location.hash] && location.pathname === '/') { location.replace(OLD[location.hash]); return; }

  /* ---------- Javni sajt ---------- */
  (function openNow() {
    const el = $('#openNow'); if (!el) return;
    const h = HOURS[now.getDay()], sutra = HOURS[(now.getDay() + 1) % 7];
    const t = now.getHours() + now.getMinutes() / 60;
    let txt;
    if (!h) txt = 'Nedeljom ne radimo. Odmaramo se, kao i vi.';
    else if (t >= h[0] && t < h[1]) txt = '<b>Otvoreno</b> danas do ' + hh(h[1]);
    else if (t < h[0]) txt = 'Danas radimo ' + hh(h[0]) + '–' + hh(h[1]);
    else txt = '<b>Zatvoreno.</b> Otvaramo ' + (sutra ? 'sutra u ' + hh(sutra[0]) : 'u ponedeljak u ' + hh(HOURS[1][0])) + '.';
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
    $$('.feature img').forEach(img => {
      const zone = img.closest('figure');
      zone.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        const r = img.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2)));
        const y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2)));
        img.style.setProperty('--ry', (x * 11).toFixed(1) + 'deg');
        img.style.setProperty('--rx', (-y * 9).toFixed(1) + 'deg');
        img.style.setProperty('--sx', (-x * 11).toFixed(0) + 'px');
        img.style.setProperty('--sy', (-y * 7).toFixed(0) + 'px');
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
    const tops = [];
    $$('.w', h).forEach(w => {
      if (!tops.includes(w.offsetTop)) tops.push(w.offsetTop);
      w.firstChild.style.animationDelay = (0.1 + tops.indexOf(w.offsetTop) * 0.16) + 's';
    });
  })();
  (function heroSlides() {
    const box = $('#heroSlides'); if (!box || reduced) return;
    const imgs = $$('img', box), cap = $('#heroCap');
    /* ostale slike se učitavaju tek pred svoju smenu */
    const load = im => { if (!im.dataset.src) return; im.sizes = im.sizes || '500px'; im.srcset = im.dataset.srcset; im.src = im.dataset.src; delete im.dataset.src; };
    let i = 0, hover = false;
    /* dok je miš na slici, smena stoji */
    box.addEventListener('pointerenter', e => { hover = e.pointerType === 'mouse'; });
    box.addEventListener('pointerleave', () => { hover = false; });
    setTimeout(() => load(imgs[1]), 2200);
    setInterval(() => {
      if (document.hidden || hover) return;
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
    }, 6000);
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
  /* Obaveštenje u traci i meni keteringa stižu iz portala (restoran ih menja u delu Podešavanja). Ako ne stignu, sajt ostaje kakav jeste. */
  (function fromPortal() {
    const bar = $('#notice'), box = $('#katMeni');
    if ((!bar && !box) || !window.fetch) return;
    fetch('/api/javno').then(r => r.ok ? r.json() : null).then(j => {
      if (!j) return;
      if (bar && j.notice) { bar.textContent = j.notice; bar.hidden = false; }
      if (box && j.menu && j.menu.length) {
        box.innerHTML = j.menu.map(m => `<h3>${longDate(fromIso(m.day))}</h3><ul class="dishes">${m.dishes.map(x => `<li><span class="n">${esc(x.name)}${(x.tags || []).includes('posno') ? ' <span class="tag">Posno</span>' : ''}</span>${x.description ? `<span class="d">${esc(x.description)}</span>` : ''}</li>`).join('')}</ul>`).join('');
        const kol = $('#katKol');
        if (kol) { kol.hidden = false; kol.closest('.two').classList.remove('solo'); }
      }
    }).catch(() => { });
  })();
  (function moreReviews() {
    const btn = $('#recMore'), box = $('#recenzije'); if (!btn || !box) return;
    btn.addEventListener('click', () => { box.classList.add('all'); btn.parentNode.hidden = true; const f = $$('.rec', box)[3]; if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); } });
  })();
  (function forms() {
    const d = $('#rDatum'); if (d) d.min = iso(now);
    /* Rezervacija: odmah kaže ako je izabran dan ili sat kad restoran ne radi */
    const tm = $('#rVreme'), hint = $('#rHint');
    if (d && tm && hint) {
      const check = () => {
        let msg = '';
        d.setCustomValidity(''); tm.setCustomValidity('');
        if (d.value) {
          const h = HOURS[fromIso(d.value).getDay()];
          if (!h) { msg = 'Nedeljom ne radimo. Izaberite drugi dan.'; d.setCustomValidity(msg); }
          else if (tm.value) {
            const t = Number(tm.value.slice(0, 2)) + Number(tm.value.slice(3, 5)) / 60;
            if (t < h[0] || t >= h[1]) { msg = 'Tog dana radimo od ' + String(h[0]).padStart(2, '0') + ' do ' + h[1] + ' h. Izaberite vreme u tom rasponu.'; tm.setCustomValidity(msg); }
          }
        }
        hint.textContent = msg; hint.hidden = !msg;
      };
      d.addEventListener('change', check); tm.addEventListener('change', check);
    }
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
          say('Stiglo je. Javljamo se uskoro, po mogućstvu pre nego što ogladnite.', 'ok');
        } catch (err) {
          say('Nešto je zapelo i upit nije poslat. Probajte ponovo ili nas pozovite na 063 457 966.', 'err');
        }
        btn.disabled = false;
      });
      f.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) e.target.setAttribute('aria-invalid', 'false'); });
    });
  })();

})();
