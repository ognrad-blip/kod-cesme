"""Priprema slika za sajt Kod Cesme.

Upotreba:  python3 tools/slike.py <folder sa originalima> [img folder]

Od svakog originala pravi webp u vise sirina (za srcset), blago ujednacava
topli ton i nikad ne uvecava sliku preko originala (osim isecenih tanjira, koji
svi idu na isto platno 1200x1200). Nove fotografije: dodati red u spisak ispod.
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'img')
TARGET = np.array([1.05, 1.0, 0.93])   # topao ton: malo vise crvene, manje plave


def warm(im, strength=0.4):
    """Delimicno pomera prosecnu boju ka toplom cilju. Radi i sa providnoscu."""
    rgba = im.mode == 'RGBA'
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3]
    lum = rgb.mean(axis=2)
    m = (alpha > 200) & (lum > 40) & (lum < 225)
    if m.sum() < 100:
        return im
    mean = rgb[m].mean(axis=0)
    gain = (TARGET * mean.mean() / mean) ** strength
    gain = np.clip(gain / gain[1], 0.9, 1.1)
    rgb = np.clip(rgb * gain, 0, 255)
    out = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), 'RGBA')
    return out if rgba else out.convert('RGB')


def save(im, name, widths, q=80):
    made = []
    for w in widths:
        w = min(w, im.width)
        if w in made or (w < im.width and w > im.width * 0.85):
            continue   # bez gotovo istih velicina
        r = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(os.path.join(OUT, f'{name}-{w}.webp'), 'WEBP', quality=q, method=6)
        made.append(w)
    return made


def crop_ratio(im, ratio, cy=0.5):
    """Iseca sliku na odnos sirina/visina, sa tezistem po visini cy (0..1)."""
    w, h = im.size
    if w / h > ratio:
        nw = round(h * ratio); x = (w - nw) // 2
        return im.crop((x, 0, x + nw, h))
    nh = round(w / ratio); y = round((h - nh) * cy)
    return im.crop((0, y, w, y + nh))


def photo(src, name, ratio=None, cy=0.5, widths=(400, 640, 900, 1200), q=80):
    im = Image.open(os.path.join(SRC, src)).convert('RGB')
    if ratio:
        im = crop_ratio(im, ratio, cy)
    print(name, im.size, save(warm(im), name, widths, q))


def krug(src, name, box, widths=(400, 640)):
    """Kvadratni isecak (levo, gore, stranica) iz originala, za okrugle slike."""
    x, y, a = box
    im = Image.open(os.path.join(SRC, src)).convert('RGB').crop((x, y, x + a, y + a))
    print(name, im.size, save(warm(im), name, widths))


def cutout(src, name, fill=0.9, canvas=1200):
    """Isecen tanjir na providnom kvadratnom platnu; svi tanjiri iste sirine."""
    im = Image.open(os.path.join(SRC, src)).convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    a = im.getchannel('A').filter(ImageFilter.GaussianBlur(1.2))
    a = a.point(lambda v: 0 if v < 90 else min(255, int((v - 90) * 255 / 120)))  # mekana, malo uvucena ivica
    im.putalpha(a)
    im = warm(im, 0.55)
    w = round(canvas * fill)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    c = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    c.paste(im, ((canvas - im.width) // 2, (canvas - im.height) // 2), im)
    print(name, save(c, name, (600, 1200), 86))


if __name__ == '__main__':
    # hero krug i kruzne slike (1:1)
    photo('06-mesna-plata.jpg', 'k-mesna-plata', 1, 0.45)
    photo('09-rol-pire.jpg', 'k-rol', 1, 0.6)
    photo('h-cevapi.jpg', 'k-cevapi', 1)
    photo('14-brusketi.jpg', 'k-brusketi', 1, 0.5)
    photo('17-pogaca.jpg', 'k-lepinja', 1, 0.5)
    photo('18-hleb-predjela.jpg', 'k-hleb-predjela', 1, 0.75)
    photo('07-gulas.jpg', 'k-gulas', 1, 0.95)
    photo('13-pastrmka-blitva.jpg', 'k-pastrmka', 1, 0.75)
    photo('15-spagete.jpg', 'k-spagete', 1)
    photo('19-pita-jabuka.jpg', 'k-pita-jabuka', 1, 0.6)
    # galerija (3:4)
    for s, n, cy in [('06-mesna-plata.jpg', 'mesna-plata', .5), ('10-cevapi.jpg', 'cevapi-supa', .5),
                     ('13-pastrmka-blitva.jpg', 'pastrmka', .8), ('14-brusketi.jpg', 'brusketi', .5),
                     ('15-spagete.jpg', 'spagete', .5), ('19-pita-jabuka.jpg', 'pita-jabuka', .7),
                     ('21-domaci-kolac.jpg', 'domaci-kolac', .5), ('18-hleb-predjela.jpg', 'hleb-predjela', .8)]:
        photo(s, 'g-' + n, 3 / 4, cy, (360, 600, 900))
    # „Po čemu nas pamte“: tri okrugle slike, tanjir u sredini
    krug('01-rol.jpg', 't-rol', (77, 432, 900))
    krug('03-pastrmka.jpg', 't-pastrmka', (58, 341, 832))
    krug('04-kolac.jpg', 't-kolac', (63, 200, 932))
    # prijava u portal: sto sa tanjirom
    photo('01-rol.jpg', 'prijava', widths=(800, 1065), q=72)
    # iseceni tanjiri, isti tretman (od 21. 12. 2026. se ne koriste na sajtu)
    cutout('cut-rol.webp', 'tanjir-rol')
    cutout('cut-kolac.png', 'tanjir-kolac')
    cutout('cut-pastrmka.png', 'tanjir-pastrmka', fill=0.8)
    # male slike gostiju uz recenzije (sa Google profila)
    rec = os.path.join(SRC, 'rec')
    if os.path.isdir(rec):
        for f in sorted(os.listdir(rec)):
            photo(os.path.join('rec', f), 'rec-' + f[:-4], 1, widths=(124,), q=82)
    # siroka pozadina
    photo('zdravica.jpg', 'zdravica', 16 / 11, 0.42, widths=(800, 1600), q=58)
    # logo i favicon
    logo = Image.open(os.path.join(SRC, 'logo.png')).convert('RGBA')
    logo = logo.crop(logo.getbbox())
    s = max(logo.size); sq = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    sq.paste(logo, ((s - logo.width) // 2, (s - logo.height) // 2), logo)
    sq.resize((96, 96), Image.LANCZOS).save(os.path.join(OUT, 'logo-96.webp'), 'WEBP', quality=90)
    sq.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT, '..', 'favicon-32.png'))
    for size, fn in [(180, 'apple-touch-icon.png'), (512, 'icon-512.png')]:
        bg = Image.new('RGBA', (size, size), (11, 38, 32, 255))
        inner = sq.resize((round(size * .76),) * 2, Image.LANCZOS)
        bg.paste(inner, ((size - inner.width) // 2,) * 2, inner)
        bg.convert('RGB').save(os.path.join(OUT, '..', fn), optimize=True)
