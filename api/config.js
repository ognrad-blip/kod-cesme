// Javni podaci koje pregledač treba da bi se povezao sa bazom (adresa i javni ključ).
const { URL, ANON, send } = require('./_lib');
module.exports = (req, res) => {
  if (!URL || !ANON) return send(res, 500, { error: 'Baza nije povezana.' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  send(res, 200, { url: URL, key: ANON });
};
