# Restoran Kod Česme

Sajt restorana i portal za porudžbine firmi.

- `index.html`, `jelovnik/`, `ketering/`, `en/` (jelovnik na engleskom), `privatnost/`, `404.html`, `portal/`: strane sajta. Ne menjaju se ručno, pravi ih `python3 tools/build.py` (pregled) ili `python3 tools/build.py --live` (objava).
- `styles.css`, `app.js`: izgled i ponašanje sajta. `portal.js`: portal za firme (`/portal`).
- `api/`: serverske funkcije portala (Vercel): prijava PIN-om, nalozi, registracija, podešavanje baze, i `javno` (obaveštenje u traci sajta i meni keteringa bez cena, koje restoran menja u portalu, deo Podešavanja).
- `db/`: tabele i pravila pristupa baze (Supabase), po redu. Nove datoteke pokreće `/api/setup` uz tajni kod.
- `img/`, `fonts/`: obrađene fotografije i fontovi.
