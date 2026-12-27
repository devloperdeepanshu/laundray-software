// Garments inside one billed set item, used to fill "Tags per piece" for set items.
// Keep in sync with SET_RULES in client/src/config/garmentCatalog.js.
const SERVICE_SUFFIX_RE = /\s*\((Dryclean|Wash & Iron|Steam Iron|Steam)\)/i;

const SET_RULES = [
  [/\bsuit 3 (pcs|pc|piece)\b|\b3 (pcs|pc|piece) suit\b|\bthree piece\b/, 3],
  [/\bsuit 2 (pcs|pc|piece)\b|\b2 (pcs|pc|piece) suit\b|\btwo piece\b|\bcoat pant\b|\bjodhpuri suit\b/, 2],
  [/\bsherwani 2 (pcs|pc|piece)\b/, 2],
  [/\bindo ?western suit\b|\bindowestern suit\b/, 3],
  [/\bkurta (pajama|pyjama|payjama)\b/, 2],
  [/\bladies suit\b/, 3],
  [/\blehenga 2 (pcs|pc|piece)\b/, 2],
  [/\bsaree with blouse\b/, 2],
  [/\bshirt trouser\b/, 2],
  [/\blehenga chunni\b/, 2],
];

function setTagCount(name) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(SERVICE_SUFFIX_RE, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const hit = SET_RULES.find(([re]) => re.test(clean));
  return hit ? hit[1] : null;
}

module.exports = { setTagCount };
