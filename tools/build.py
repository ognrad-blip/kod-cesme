"""Pravi tri stranice sajta iz zajednickih delova:  /  /jelovnik/  /ketering/

Upotreba:  python3 tools/build.py            (pregled: vide se polja "CEKA")
           python3 tools/build.py --live     (objava: polja "CEKA" su sakrivena)

Menja se ovde, pa se pokrene skripta. index.html, jelovnik/index.html i
ketering/index.html se ne menjaju rucno.
"""
import os, sys, glob, json, datetime
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
LIVE = '--live' in sys.argv
SITE = 'https://kod-cesme.vercel.app'      # promeniti kad se prebaci domen
TEL, TEL_TXT = '+38163457966', '063 457 966'
MAIL = 'restorankodcesme@gmail.com'
MAPS = 'https://maps.app.goo.gl/VH5N378zyH3riDam6'
LAT, LNG = 43.8293121, 19.8031832
INSTA = 'https://www.instagram.com/kodcesme_restaurant/'
RECENZIJA = 'https://search.google.com/local/writereview?placeid=ChIJZ27r_bAtWEcRL7yc8d-2eZg'   # direktan link za pisanje recenzije

# Recenzije sa Google profila (stanje 16. 12. 2026: ocena 4,9 od 97). Tekst je kako su ga gosti napisali;
# kod Predraga je izvod. Slike su one koje je taj gost postavio uz recenziju.
RECENZIJE = [
    ('Predrag M.', 'Svratili smo sasvim slučajno, jako prijatno smo dočekani, ambijent je ušuškan i opušten, hrana fantastična, cene realne. […] Sada znam gde da svraćam na putu za Zlatibor ili Crnu Goru! Pozdrav iz Novog Sada.', ['predrag-1', 'predrag-2', 'predrag-3']),
    ('Jelena C.', 'Prelep restoran, divna hrana (samo mrvicu cimeta u kolač sa jabukama), pristupačne cene, usluga presavršena... Za svaku preporuku.', ['jelena-1', 'jelena-2']),
    ('Ana P.', 'Preporuka od srca da svratite i uživate u fenomenalnoj usluzi, preukusnom jelu i u prelepom ambijentu. Sve, od čorbice, preko mesa i salate do kafe za čistu desetku.', []),
    ('Ivan Lj.', 'Lep mali restoran sa odlicnom hranom. Osoblje izuzetno ljubazno. Cene vise nego povoljne. Vredi posetiti.', ['ivan-1', 'ivan-2']),
    ('Branka R.', 'Sve je savrseno, od hrane preko usluge do prave domacinske atmosfere. Tri sata nam proletelo, izasli siti i veseli.', ['branka-1']),
    ('Marija R.', 'Sve pohvale za vlasnike, izuzetno su ljubazni i prijatni. Hrana je veoma ukusna, lokal lepo uređen, a atmosfera mirna i prijatna za uživanje. Rado ćemo ponovo doći.', []),
    ('Ivana T.', 'Prijatna atmosfera, preukusna hrana, veoma uslužno i prijatno osoblje. Sve preporuke. Sigurno cemo opet doći.', ['ivana-1', 'ivana-2']),
    ('Tamara', 'Ako tražite mir, dobru klopu i lepo mesto za predah, 10/10 preporuka!', ['tamara-1', 'tamara-2']),
    ('K. K.', 'Malo je reći fenomenalno. Vredi svakog sekunda provedenog. Profesionalni, uslužni, ljubazni, pozitivni, hrana je izuzetno ukusna. Obavezno probati zlatiborski rol. Cene su pristupačne.', []),
]


def recenzije():
    out = []
    for name, text, imgs in RECENZIJE:
        ph = ''
        if imgs:
            ph = '<div class="rec-foto">' + ''.join(pic('rec-' + i, 'Fotografija gosta uz recenziju', '84px') for i in imgs) + '</div>'
        out.append(f'<figure class="rec"><span class="zvezde" aria-label="5 od 5 zvezdica" role="img">★★★★★</span><blockquote>{text}</blockquote>{ph}<figcaption>{name}</figcaption></figure>')
    return '\n        '.join(out)


def pic(name, alt, sizes, cls='', lazy=True, extra=''):
    files = sorted(glob.glob(os.path.join(ROOT, 'img', name + '-*.webp')), key=lambda f: int(f.rsplit('-', 1)[1][:-5]))
    assert files, name
    ws = [int(f.rsplit('-', 1)[1][:-5]) for f in files]
    w, h = Image.open(files[-1]).size
    srcset = ', '.join(f'/img/{name}-{x}.webp {x}w' for x in ws)
    c = f' class="{cls}"' if cls else ''
    load = ' loading="lazy" decoding="async"' if lazy else ' fetchpriority="high" decoding="async"'
    return f'<img{c} src="/img/{name}-{ws[-1]}.webp" srcset="{srcset}" sizes="{sizes}" width="{w}" height="{h}" alt="{alt}"{load}{extra}>'


def ceka(text, cls='', tag='p'):
    return f'<{tag} class="ceka {cls}"><span><b>Čeka:</b> {text}</span></{tag}>'




def head(title, desc, path, ld=None, preload=''):
    url = SITE + path
    ldj = f'\n<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>' if ld else ''
    return f'''<!DOCTYPE html>
<html lang="sr-Latn" class="{'' if LIVE else 'pregled'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="restaurant">
<meta property="og:locale" content="sr_RS">
<meta property="og:image" content="{SITE}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b2620">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/cormorant-garamond-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/eb-garamond-latin.woff2" as="font" type="font/woff2" crossorigin>
{preload}<link rel="stylesheet" href="/styles.css">{ldj}
</head>
'''


def header(cur):
    def a(href, key, text):
        c = ' aria-current="page"' if key == cur else ''
        return f'<a href="{href}"{c}>{text}</a>'
    return f'''<a class="skip" href="#sadrzaj">Preskoči na sadržaj</a>
<header class="top on-dark">
  <div class="wrap">
    <a class="brand" href="/"><img src="/img/logo-96.webp" width="40" height="40" alt=""> Kod Česme</a>
    <button class="menu-btn" id="menuBtn" aria-expanded="false" aria-controls="nav" aria-label="Otvori navigaciju">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    </button>
    <nav class="nav" id="nav" aria-label="Glavna navigacija">
      {a('/', 'pocetna', 'Početna')}
      {a('/jelovnik', 'jelovnik', 'Jelovnik')}
      {a('/ketering', 'ketering', 'Ketering za firme')}
      <a href="/#kontakt">Kontakt</a>
      <a href="/portal">Prijava za firme</a>
      <a class="btn btn-gold btn-sm" href="/#rezervacija">Rezervišite</a>
    </nav>
  </div>
</header>
'''


HOURS = '<table class="hours"><tr><td>Ponedeljak–četvrtak</td><td>08–21</td></tr><tr><td>Petak</td><td>08–22</td></tr><tr><td>Subota</td><td>09–22</td></tr><tr><td>Nedelja</td><td>Zatvoreno</td></tr></table>'

FOOTER = f'''<footer class="foot-bar on-dark">
  <div class="wrap">
    <a class="brand" href="/"><img src="/img/logo-96.webp" width="40" height="40" alt="" loading="lazy"> Kod Česme</a>
    <p>Stari put 72A, Bela Zemlja, 31000 Užice · <a href="tel:{TEL}">{TEL_TXT}</a></p>
    <nav aria-label="Donja navigacija"><a href="/jelovnik">Jelovnik</a><a href="/ketering">Ketering za firme</a><a href="/#rezervacija">Rezervacija</a><a href="/#kontakt">Kontakt</a><a href="/portal">Prijava za firme</a><a href="{INSTA}" target="_blank" rel="noopener">Instagram</a></nav>
    <p class="copy">© {datetime.date.today().year} Restoran Kod Česme</p>
  </div>
</footer>
'''


def callbar(second_href, second_txt):
    return f'''<div class="callbar">
  <a class="btn btn-navy" href="tel:{TEL}">Pozovi {TEL_TXT}</a>
  <a class="btn btn-line" href="{second_href}">{second_txt}</a>
</div>
'''


def li(n, p, d='', tag='', img=''):
    t = {'rec': ' <span class="tag rec">Preporuka</span>', 'posno': ' <span class="tag">Posno</span>'}.get(tag, '')
    dd = f'<span class="d">{d}</span>' if d else ''
    im = pic(img, '', '64px', 'thumb') if img else ''
    c = ' class="has-img"' if img else ''
    price = f'{p:,}'.replace(',', '.')
    return f'<li{c}>{im}<span class="n">{n}{t}</span>{dd}<span class="p">{price}</span></li>'


# ---------------------------------------------------------------- JELOVNIK (pravi jelovnik restorana)
MENU = [
    ('dorucak', 'Doručak', [
        ('Komplet lepinja', 400, '', '', 'k-lepinja'),
        ('Omlet po izboru', 440, 'Sir, šunka, pečurke'),
        ('Uštipci sa kajmakom i ajvarom', 440),
        ('Doručak „Kod Česme“', 550, '2 jaja, 2 kobasice, beli sir, senf, uštipci, paradajz'),
        ('Punjene prženice', 490, 'Sir, šunka, pavlaka'),
        ('Kačamak sa hrskavom slaninom i kajmakom', 440),
        ('Jaja na oko po izboru', 440, 'Sa šunkom ili slaninom')]),
    ('supe', 'Supe i čorbe', [('Pileća supa', 300), ('Juneća čorba', 350)]),
    ('glavna', 'Glavna jela', [
        ('Zapečeni prebranac sa domaćim kobasicama', 700),
        ('Karađorđeva šnicla', 990),
        ('Zlatiborski rol', 990, 'Punjeni rolovani svinjski šol sa pire krompirom u sosu od kajmaka', 'rec', 'k-rol'),
        ('Ćevapi na kajmaku', 900, '', '', 'k-cevapi'),
        ('Domaći ražnjići', 990, 'Uz tzatziki i začinjene kriške krompira'),
        ('Svinjski vrat na grilu', 990, 'Sa kolslou salatom i krompirićima'),
        ('Gurmanski uštipci', 900, 'Sočni domaći uštipci od mlevenog mesa punjeni kačkavaljem i slaninom'),
        ('Pileći medaljoni', 850, 'U sosu od pršute i pečuraka'),
        ('Hrskava piletina', 850, 'Sa pomfritom i tartar sosom'),
        ('Česmin roštilj za dvoje', 1800, 'Domaće kobasice, vešalice, ćevapi, gurmanski uštipci, pileći file, pomfrit, tartar sos. Za dvoje. Ili za jednog veoma odlučnog.'),
        ('File pastrmke na žaru', 1450, 'Sa dalmatinskim varivom', '', 'k-pastrmka')]),
    ('paste', 'Paste', [
        ('Bolonjeze', 850, '', '', 'k-spagete'),
        ('Karbonara', 790),
        ('Pene sa piletinom', 790, 'U sosu od pršute, tikvica, luka i šampinjona'),
        ('Pene sa povrćem u crvenom sosu', 750, '', 'posno')]),
    ('salate', 'Salate', [
        ('Cezar', 750, 'Pileći file, ajsberg, hrskava slanina, čeri, krutoni, parmezan, cezar dresing'),
        ('Šopska', 310), ('Srpska', 320), ('Kupus', 250), ('Vitaminska', 390), ('Miks zelenih salata', 370), ('Grčka', 450)]),
    ('prilozi', 'Prilozi', [('Pomfrit', 250), ('Domaći krompir', 250), ('Grilovano povrće', 300), ('Prebranac', 250)]),
    ('deciji', 'Dečiji jelovnik', [
        ('Pileći štapići u susamu', 430, 'Sa pomfritom i tartar sosom ili kečapom'),
        ('Mini ćevapi', 430, 'Sa pomfritom i kečapom'), ('Pasta po izboru', 430), ('Mini burger', 430)]),
    ('dezerti', 'Dezerti', [
        ('Fini kolač sa jabukama', 350, 'Topao, sa kuglom sladoleda od vanile'),
        ('Domaći čizkejk', 350, 'Zapečen, sa prelivom od šumskog voća'),
        ('Tiramisu', 400), ('Čoko mus sa bobicama', 400)]),
]
CAT_SHORT = {'deciji': 'Dečiji'}
CAT_NOTE = {'deciji': 'Za male goste. Ako veliki naruče isto, ne pitamo.', 'dezerti': 'Za drugi stomak.'}


def item(t):
    n, p = t[0], t[1]
    d = t[2] if len(t) > 2 else ''
    tag = t[3] if len(t) > 3 else ''
    img = t[4] if len(t) > 4 else ''
    return li(n, p, d, tag, img)


# ---------------------------------------------------------------- POČETNA
def pocetna():
    slides = [('k-mesna-plata', 'Mesna plata'), ('k-rol', 'Zlatiborski rol'), ('k-cevapi', 'Ćevapi na kajmaku'),
              ('k-brusketi', 'Brusketi'), ('k-lepinja', 'Komplet lepinja'), ('k-hleb-predjela', 'Domaći hleb i predjela')]
    sizes = '(max-width:860px) 270px, min(500px, 56vh)'
    first = pic(slides[0][0], '', sizes, 'on first', lazy=False, extra=f' data-cap="{slides[0][1]}"')
    rest = ''
    for n, cap in slides[1:]:
        tag = pic(n, '', sizes, '', extra=f' data-cap="{cap}"')
        tag = tag.replace(' src="', ' data-src="').replace(' srcset="', ' data-srcset="').replace(' loading="lazy"', '')
        rest += '\n          ' + tag
    gal = [('g-mesna-plata', 'Mesna plata sa prilozima'), ('g-cevapi-supa', 'Ćevapi na kajmaku i pileća supa'),
           ('g-pastrmka', 'Pastrmka sa blitvom i krompirom'), ('g-brusketi', 'Brusketi sa pečenom paprikom i pršutom'),
           ('g-spagete', 'Špagete bolonjeze'), ('g-hleb-predjela', 'Domaći hleb i topla predjela'),
           ('g-pita-jabuka', 'Pita od jabuka. Sladoled se topi, ali ne čeka dugo.'), ('g-domaci-kolac', 'Domaći kolač, tek izvađen iz rerne')]
    gal_html = '\n        '.join(f'<figure class="reveal">{pic(n, c, "(max-width:860px) 46vw, 260px")}<figcaption>{c}</figcaption></figure>' for n, c in gal)
    ld = {
        '@context': 'https://schema.org', '@type': 'Restaurant', 'name': 'Restoran Kod Česme', 'url': SITE + '/',
        'image': [SITE + '/og.jpg', SITE + '/img/k-mesna-plata-608.webp'], 'logo': SITE + '/icon-512.png',
        'servesCuisine': 'Srpska domaća kuhinja', 'priceRange': '250–1.800 RSD',
        'hasMenu': SITE + '/jelovnik', 'acceptsReservations': True, 'hasMap': MAPS, 'sameAs': [INSTA],
        'address': {'@type': 'PostalAddress', 'streetAddress': 'Stari put 72A', 'addressLocality': 'Drijetanj, Užice', 'postalCode': '31000', 'addressCountry': 'RS'},
        'geo': {'@type': 'GeoCoordinates', 'latitude': LAT, 'longitude': LNG},
        'telephone': TEL, 'email': MAIL,
        'openingHoursSpecification': [
            {'@type': 'OpeningHoursSpecification', 'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], 'opens': '08:00', 'closes': '21:00'},
            {'@type': 'OpeningHoursSpecification', 'dayOfWeek': 'Friday', 'opens': '08:00', 'closes': '22:00'},
            {'@type': 'OpeningHoursSpecification', 'dayOfWeek': 'Saturday', 'opens': '09:00', 'closes': '22:00'}]}
    return head('Restoran Kod Česme | Domaća kuhinja na Beloj Zemlji kod Užica',
                'Restoran Kod Česme na Beloj Zemlji kod Užica. Domaće, al’ malo drugačije: sveža klopa svaki dan. Rezervacije na 063 457 966. Dostava od Užica do Sušice i ketering kuvanih jela za firme.',
                '/', ld, '<link rel="preload" as="image" href="/img/k-mesna-plata-608.webp" imagesrcset="/img/k-mesna-plata-400.webp 400w, /img/k-mesna-plata-608.webp 608w" imagesizes="(max-width:860px) 270px, min(500px, 56vh)" fetchpriority="high">\n') + f'''<body class="public">
<div id="site">
{header('pocetna')}
<main id="sadrzaj">
  <div class="hero on-dark">
    <div class="wrap">
      <div>
        <h1 class="split hero-title" aria-label="Domaće, al’ malo drugačije! Kod Česme! (sveža klopa svaki dan)"><span class="w l1" aria-hidden="true"><span>Domaće,<br>al’ malo drugačije!</span></span><span class="w l2" aria-hidden="true"><span>Kod Česme!</span></span><span class="w l3" aria-hidden="true"><span>(sveža klopa svaki dan)</span></span></h1>
        <p class="lead">Restoran na Beloj Zemlji. Kuvamo onako kako se kuva kod kuće, a firmama nudimo i poseban meni, koji dostavljamo od Užica do Sušice.</p>
        <div class="cta">
          <a class="btn btn-gold" href="#rezervacija">Rezervišite sto</a>
          <a class="btn btn-ghost" href="/jelovnik">Pogledajte jelovnik</a>
        </div>
        <div class="hero-facts">
          <span><b>Stari put 72A</b>, Bela Zemlja</span><span><b>Dostava</b> od Užica do Sušice</span>
          <span id="openNow"></span>
        </div>
      </div>
      <figure class="hero-photo">
        <div class="slides rounds" id="heroSlides" role="img" aria-label="Jela iz naše kuhinje">
          <svg class="ring-draw" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49.6" pathLength="1"/></svg>
          {first}{rest}
        </div>
        <figcaption id="heroCap">{slides[0][1]}</figcaption>
      </figure>
    </div>
  </div>

  <section class="paper dnevni" id="danas">
    <div class="wrap dnevni-grid">
      <figure class="dnevni-foto">{pic('k-cevapi', 'Ćevapi na kajmaku u zemljanoj posudi', '(max-width:860px) 240px, 340px', 'ring ring-toffee')}</figure>
      <div class="listic">
        <p class="listic-date" id="todayDate" hidden></p>
        <h2 id="todayTitle">Iz našeg jelovnika</h2>
        <ul class="dishes" id="todayList">
          {li('Juneća čorba', 350)}
          {li('Ćevapi na kajmaku', 900)}
          {li('Karađorđeva šnicla', 990)}
          {li('Pileći medaljoni', 850, 'U sosu od pršute i pečuraka')}
          {li('Zapečeni prebranac sa domaćim kobasicama', 700)}
        </ul>
        <p class="listic-foot">Cene su u dinarima. Kajmak je uračunat ;-) <a href="/jelovnik">Ceo jelovnik</a></p>
        {ceka('dnevni meni kuvanih jela. Kad ga pošaljete, ovaj listić postaje „Danas kuvamo“ sa datumom i jelima za taj dan.')}
      </div>
    </div>
  </section>

  <section class="dark on-dark" id="preporuke">
    <div class="wrap">
      <div class="center-head">
        <h2>Po čemu nas pamte</h2>
        <p>Tri jela o kojima gosti pišu recenzije. Jedno je dobilo i savet za cimet.</p>
      </div>
      <div class="feature">
        <figure>{pic('tanjir-rol', 'Zlatiborski rol na pire krompiru', '(max-width:760px) 300px, 320px', 'cut')}<figcaption><h3>Zlatiborski rol</h3><span>Punjeni rolovani svinjski šol sa pire krompirom u sosu od kajmaka</span><b>990 RSD</b></figcaption></figure>
        <figure>{pic('tanjir-pastrmka', 'File pastrmke na žaru sa dalmatinskim varivom', '(max-width:760px) 300px, 320px', 'cut')}<figcaption><h3>File pastrmke na žaru</h3><span>Sa dalmatinskim varivom</span><b>1.450 RSD</b></figcaption></figure>
        <figure>{pic('tanjir-kolac', 'Fini kolač sa jabukama i sladoledom od vanile', '(max-width:760px) 300px, 320px', 'cut')}<figcaption><h3>Fini kolač sa jabukama</h3><span>Topao, sa kuglom sladoleda od vanile. O cimetu se još razmišlja.</span><b>350 RSD</b></figcaption></figure>
      </div>
      <p class="center-cta"><a class="btn btn-ghost" href="/jelovnik">Pogledajte ceo jelovnik</a></p>
    </div>
  </section>

  <section class="toffee on-dark" id="ketering-firme">
    <div class="wrap split">
      <div>
        <h2>Topao ručak za vašu firmu. Bez telefoniranja i bez pitanja „ko je šta naručio“.</h2>
        <p class="lead">Svaka firma dobija svoj nalog. Birate jela do sedam dana unapred, predomišljate se do 10 sati dan pre isporuke, a mi dovozimo u termin koji vam odgovara. Topao, naravno.</p>
        <div class="cta"><a class="btn btn-gold" href="/ketering">Kako radi ketering</a></div>
      </div>
      {pic('k-gulas', 'Gulaš u zemljanoj posudi', '(max-width:860px) 260px, 380px', 'ring')}
    </div>
  </section>

  <section class="paper" id="o-nama">
    <div class="wrap about">
      <div class="about-photos">
        {ceka('uspravna fotografija česme ili kamenog zida', 'foto f1', 'div')}
        {ceka('kuvar Bojan u kuhinji', 'foto f2', 'div')}
        {'' if not LIVE else pic('g-hleb-predjela', 'Sto u restoranu sa domaćim hlebom i toplim predjelima', '(max-width:860px) 80vw, 380px') + pic('k-lepinja', 'Komplet lepinja', '200px')}
      </div>
      <div>
        <h2>Kamen, drvo i kuhinja koja ne žuri</h2>
        <p>Kod Česme se ne kuva na brzinu. Kuvar Bojan radi sa jednostavnim stvarima: svežim mesom, svežim povrćem i strpljenjem, kog u kuhinji nikad nije previše.</p>
        <p>Sve što stigne na sto napravljeno je ovde, kod nas. Zato jela ne slikate zbog Instagrama, nego zato što ćete sutra nekome pričati o njima.</p>
        {ceka('vaš tekst za ovaj deo: odakle ime „Kod Česme“, ko kuva i otkad, šta je posebno. Do tada stoji privremeni tekst.')}
        <dl class="facts">
          <div><dt>Kuva</dt><dd>Bojan</dd></div>
          <div><dt>Gde smo</dt><dd>Stari put 72A, Bela Zemlja</dd></div>
          <div><dt>Radimo</dt><dd>Ponedeljak do subote. Nedeljom se i mi odmaramo.</dd></div>
        </dl>
      </div>
    </div>
  </section>

  <section class="toast">
    {pic('zdravica', 'Gosti nazdravljaju rakijom za drvenim stolom', '100vw', 'toast-bg')}
    <div class="wrap">
      <h2>Živeli!</h2>
      <p>Za sto se ovde seda bez žurbe, a ustaje još sporije. Jedna gošća je napisala da im je proletelo tri sata. Verujemo joj. Dovedite društvo, ostalo je naša briga.</p>
      <a class="btn btn-gold" href="#rezervacija">Rezervišite sto</a>
    </div>
  </section>

  <section class="dark on-dark trpeza" id="trpeza">
    <div class="wrap">
      <div class="gal-head"><h2>Sa naše trpeze</h2><p>Bez filtera i bez stilista za hranu. Ovako jela stižu na sto; slikali smo ih mi i naši gosti, obično pre prvog zalogaja.</p></div>
      <div class="galerija">
        {gal_html}
      </div>
    </div>
  </section>

  <section class="stone dokaz" id="gosti">
    <div class="wrap">
      <div class="dokaz-head">
        <div><h2>Šta kažu gosti</h2><p class="dokaz-sub">Recenzije sa našeg Google profila, doslovno, i sa sve slovima bez kvačica. Nismo ništa ispravljali, čak ni savet za cimet.</p></div>
        <a class="ocena" href="{MAPS}" target="_blank" rel="noopener" aria-label="Ocena 4,9 od 5 na osnovu 97 recenzija na Google-u">
          <b>4,9</b>
          <span><span class="zvezde" aria-hidden="true">★★★★★</span><small>97 recenzija na Google-u</small></span>
        </a>
      </div>
      <div class="recenzije">
        {recenzije()}
      </div>
      <p class="dokaz-links"><a class="btn btn-navy" href="{MAPS}" target="_blank" rel="noopener">Pogledajte sve recenzije</a><a class="btn btn-line" href="{RECENZIJA}" target="_blank" rel="noopener">Napišite i vi jednu</a><a class="btn btn-line" href="{INSTA}" target="_blank" rel="noopener">Instagram @kodcesme_restaurant</a></p>
    </div>
  </section>

  <section class="dark alt on-dark" id="rezervacija">
    <div class="wrap rez">
      <div>
        <h2>Rezervišite sto</h2>
        <p class="lead">Najbrže je pozivom, dok smo otvoreni. Posle toga se javlja samo česma.</p>
        <p><a class="tel-big" href="tel:{TEL}">{TEL_TXT}</a></p>
        <p class="rez-note">Ponedeljak do četvrtka 08–21, petak 08–22, subota 09–22.</p>
        {ceka('potvrda da su Viber i WhatsApp na 063 457 966. Tada ovde dodajem ta dva dugmeta.')}
      </div>
      <form class="form form-dark" id="rezForm" novalidate data-subject="Upit za rezervaciju stola">
        <h3>Ili ostavite upit</h3>
        <div class="row2">
          <label for="rIme">Ime<input id="rIme" name="Ime" required autocomplete="name" placeholder="Ime i prezime"></label>
          <label for="rTel">Telefon<input id="rTel" name="Telefon" required type="tel" autocomplete="tel" inputmode="tel" placeholder="06x xxx xxx"></label>
        </div>
        <div class="row3">
          <label for="rDatum">Datum<input id="rDatum" name="Datum" required type="date"></label>
          <label for="rVreme">Vreme<input id="rVreme" name="Vreme" required type="time" step="900"></label>
          <label for="rBroj">Broj osoba<input id="rBroj" name="Broj osoba" required type="number" min="1" max="200" inputmode="numeric" placeholder="4"></label>
        </div>
        <button class="btn btn-gold" type="submit">Pošaljite upit za rezervaciju</button>
        <p class="form-hint">Sto je vaš kad vam se javimo i potvrdimo.</p>
        <p class="form-msg" role="status" hidden></p>
      </form>
    </div>
  </section>

  <section class="stone kontakt" id="kontakt">
    <div class="wrap kontakt-grid">
      <div>
        <h2>Vidimo se kod česme</h2>
        <dl class="kontakt-list">
          <div><dt>Adresa</dt><dd>Stari put 72A, Bela Zemlja<br>Drijetanj, 31000 Užice<br><a href="{MAPS}" target="_blank" rel="noopener">Otvori u Google mapama</a></dd></div>
          <div><dt>Telefon</dt><dd><a href="tel:{TEL}">{TEL_TXT}</a></dd></div>
          <div><dt>Mejl</dt><dd><a href="mailto:{MAIL}">{MAIL}</a></dd></div>
          <div><dt>Instagram</dt><dd><a href="{INSTA}" target="_blank" rel="noopener">@kodcesme_restaurant</a></dd></div>
          <div><dt>Radno vreme</dt><dd>{HOURS}</dd></div>
        </dl>
      </div>
      <div class="mapa">
        <iframe title="Restoran Kod Česme na mapi" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q={LAT},{LNG}&z=15&hl=sr&output=embed"></iframe>
      </div>
    </div>
  </section>
</main>
{FOOTER}{callbar('/jelovnik', 'Jelovnik')}</div>

<script src="/app.js" defer></script>
</body>
</html>
'''


# ---------------------------------------------------------------- JELOVNIK
def jelovnik():
    chips = ''.join(f'<a href="#{i}">{CAT_SHORT.get(i, t)}</a>' for i, t, _ in MENU)
    secs = '\n'.join(f'''      <div class="menu-sec" id="{i}"><h2>{t}</h2>{f'<p class="sec-note">{CAT_NOTE[i]}</p>' if i in CAT_NOTE else ''}
        <ul class="dishes">
          {(chr(10) + "          ").join(item(x) for x in items)}
        </ul>
      </div>''' for i, t, items in MENU)
    ld = {'@context': 'https://schema.org', '@type': 'Menu', 'name': 'Jelovnik restorana Kod Česme', 'url': SITE + '/jelovnik',
          'hasMenuSection': [{'@type': 'MenuSection', 'name': t, 'hasMenuItem': [
              dict({'@type': 'MenuItem', 'name': x[0], 'offers': {'@type': 'Offer', 'price': x[1], 'priceCurrency': 'RSD'}},
                   **({'description': x[2]} if len(x) > 2 and x[2] else {})) for x in items]} for _, t, items in MENU]}
    return head('Jelovnik i cene | Restoran Kod Česme, Užice',
                'Ceo jelovnik restorana Kod Česme sa cenama: doručak, supe i čorbe, glavna jela, paste, salate, dečiji jelovnik i dezerti.',
                '/jelovnik', ld) + f'''<body class="public">
<div id="site">
{header('jelovnik')}
<main id="sadrzaj">
  <div class="page-hero on-dark">
    <div class="wrap">
      <h1>Jelovnik</h1>
      <p class="lead">Sve što kuvamo, na jednom mestu. Cene su u dinarima, a dileme su vaše.</p>
    </div>
  </div>
  <nav class="cats" aria-label="Kategorije jelovnika"><div class="wrap"><div class="cats-row">{chips}</div></div></nav>
  <section class="tight">
    <div class="wrap menu-cols">
{secs}
    </div>
    <div class="wrap menu-end">
      <p>Za rezervaciju pozovite <a href="tel:{TEL}"><b>{TEL_TXT}</b></a> ili <a href="/#rezervacija">ostavite upit</a>.</p>
    </div>
  </section>
</main>
{FOOTER}{callbar('/#rezervacija', 'Rezervacija')}</div>
<script src="/app.js" defer></script>
</body>
</html>
'''


# ---------------------------------------------------------------- KETERING
def ketering():
    return head('Ketering za firme | Kuvana jela, dostava od Užica do Sušice | Kod Česme',
                'Kuvana domaća jela za zaposlene, dostavljena u vašu firmu od Užica do Sušice. Poručivanje preko naloga firme, do sedam dana unapred.',
                '/ketering') + f'''<body class="public">
<div id="site">
{header('ketering')}
<main id="sadrzaj">
  <div class="page-hero on-dark with-photo">
    <div class="wrap">
      <div>
        <h1>Ketering za firme</h1>
        <p class="lead">Pravi kuvani ručak, topao, u vašoj firmi. Bez sendviča sa pumpe i bez dogovaranja preko pet telefona. Poručujete preko svog naloga, kad vama odgovara.</p>
        {ceka('cena „od X RSD po obroku“', 'on-dark-ceka')}
        <div class="cta"><a class="btn btn-gold" href="#upit">Zatražite ponudu</a><a class="btn btn-ghost" href="/portal">Prijava za firme</a></div>
      </div>
      {pic('k-gulas', 'Gulaš u zemljanoj posudi', '(max-width:860px) 240px, 360px', 'ring', lazy=False)}
    </div>
  </div>
  <section class="tight">
    <div class="wrap">
      <h2 class="h-sec">Kako radi</h2>
      <ol class="steps">
        <li><b>Otvaramo vam nalog</b><span>Dogovorimo cenu i termin dostave, a vi dobijate pristup portalu za svoju firmu.</span></li>
        <li><b>Birate do 7 dana unapred</b><span>Jedna osoba poručuje za sve, ili svako bira svoje. Vaša firma, vaša pravila.</span></li>
        <li><b>Menjate do 10 h dan ranije</b><span>Jelo se zaključava dan pre isporuke u 10:00, a termin dostave u 22:00. Do tada se slobodno predomišljajte.</span></li>
        <li><b>Stiže toplo, račun mesečno</b><span>Dovozimo u dogovoreni termin. Na kraju meseca stiže jedna faktura sa spiskom obroka, umesto gomile računa po fiokama.</span></li>
      </ol>
    </div>
  </section>
  <section class="paper tight">
    <div class="wrap two">
      <div>
        <h2 class="h-sec">Pravila ukratko</h2>
        <table class="rules">
          <tr><th>Poručivanje</th><td>Do 7 dana unapred, najkasnije do 10:00 dan pre isporuke</td></tr>
          <tr><th>Izmene i otkazivanje</th><td>Besplatno do zaključavanja dana</td></tr>
          <tr><th>Ko poručuje</th><td>Administrator firme za sve, ili svaki zaposleni za sebe</td></tr>
          <tr><th>Dostava</th><td>Od Užica do Sušice, u terminu koji izaberete</td></tr>
          <tr><th>Plaćanje</th><td>Mesečna faktura na firmu, ili preplata unapred uz popust</td></tr>
        </table>
      </div>
      <div>
        <h2 class="h-sec">Meni ove nedelje</h2>
        {ceka('pravi nedeljni meni keteringa (jela po danima). Primer koji je ovde stajao je uklonjen.', 'blok', 'div')}
        <p class="lead">Meni se menja svake nedelje, da ne biste u četvrtak jeli ponedeljak. Šaljemo ga uz ponudu. Pošaljite upit ispod ili pozovite <a href="tel:{TEL}">{TEL_TXT}</a>.</p>
      </div>
    </div>
  </section>
  <section id="upit">
    <div class="wrap two">
      <div>
        <h2>Zatražite ponudu</h2>
        <p class="lead">Recite nam koliko vas je i gde ste. Mi vama cenu po obroku i predlog termina dostave.</p>
        <p class="upit-tel">Brže je telefonom: <a href="tel:{TEL}"><b>{TEL_TXT}</b></a></p>
        <div class="upit-extra">
          {ceka('fotografija upakovanog obroka za ketering', 'foto f3', 'div')}
          {ceka('firme koje već poručuju (nazivi ili logotipi, uz njihovu saglasnost)', 'blok', 'div')}
        </div>
      </div>
      <form class="form" id="quoteForm" novalidate data-subject="Upit za ketering">
        <label for="qFirma">Firma<input id="qFirma" name="Firma" required autocomplete="organization" placeholder="Naziv firme"></label>
        <label for="qIme">Kontakt osoba<input id="qIme" name="Kontakt osoba" required autocomplete="name" placeholder="Ime i prezime"></label>
        <label for="qTel">Telefon ili mejl<input id="qTel" name="Telefon ili mejl" required placeholder="06x xxx xxx ili ime@firma.rs"></label>
        <div class="row2">
          <label for="qBroj">Obroka dnevno (okvirno)<input id="qBroj" name="Obroka dnevno" type="number" min="1" inputmode="numeric" placeholder="20"></label>
          <label for="qMesto">Mesto dostave<input id="qMesto" name="Mesto dostave" placeholder="Bela Zemlja, Užice..."></label>
        </div>
        <label for="qNap">Napomena<textarea id="qNap" name="Napomena" rows="3" placeholder="Od kada, koliko dana u nedelji, posna jela..."></textarea></label>
        <button class="btn btn-navy" type="submit">Pošaljite upit</button>
        <p class="form-msg" role="status" hidden></p>
      </form>
    </div>
  </section>
</main>
{FOOTER}{callbar('#upit', 'Zatražite ponudu')}</div>
<script src="/app.js" defer></script>
</body>
</html>
'''


def portal():
    return head('Portal za firme · Kod Česme', 'Prijava za firme koje poručuju ručak iz restorana Kod Česme.', '/portal').replace(
        '<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"') + f'''<body class="portal-page">
<div id="portal" class="portal"></div>
<noscript><p style="padding:40px 24px">Portal radi samo sa uključenim JavaScript-om. Porudžbine primamo i telefonom: <a href="tel:{TEL}">{TEL_TXT}</a>.</p></noscript>
<script src="/vendor/supabase.js" defer></script>
<script src="/portal.js" defer></script>
</body>
</html>
'''


def write(path, text):
    p = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(text)
    print(path, len(text))


if __name__ == '__main__':
    write('index.html', pocetna())
    write('jelovnik/index.html', jelovnik())
    write('ketering/index.html', ketering())
    write('portal/index.html', portal())
    today = datetime.date.today().isoformat()
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          ''.join(f'  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>\n' for u in ['/', '/jelovnik', '/ketering']) + '</urlset>\n')
    write('robots.txt', f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
    write('site.webmanifest', json.dumps({'name': 'Restoran Kod Česme', 'short_name': 'Kod Česme', 'start_url': '/', 'display': 'browser',
                                          'background_color': '#0b2620', 'theme_color': '#0b2620',
                                          'icons': [{'src': '/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
                                                    {'src': '/apple-touch-icon.png', 'sizes': '180x180', 'type': 'image/png'}]}, ensure_ascii=False))
