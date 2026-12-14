// BO avatar set: night-out characters, a drink raised in each hand.
// Stored on a profile as "av:<n>". Older emoji avatars still render as emoji.

type Head = 'circle' | 'squircle' | 'oval' | 'hex' | 'drop' | 'blob';
type Body = 'jacket' | 'tee' | 'hoodie' | 'shirt' | 'tank' | 'dress';
type Hair = 'cap' | 'spikes' | 'mohawk' | 'beanie' | 'bald' | 'curly' | 'part' | 'long' | 'bun' | 'pony' | 'bob' | 'slick' | 'buzz';
type Eyes = 'shades' | 'round' | 'visor' | 'chill' | 'wink' | 'dots' | 'laugh';
type Mouth = 'smirk' | 'laugh' | 'grin' | 'whoo' | 'flat';
type Drink = 'beer' | 'pint' | 'whisky' | 'martini' | 'wine' | 'bubbly' | 'shot' | 'can' | 'highball';
type Extra = 'none' | 'beard' | 'stubble' | 'stache' | 'phones' | 'earrings' | 'chain' | 'band';
type Pose = 'up' | 'out';

export type AvatarSpec = {
  glow: string; skin: string; body: string; hair: string; acc: string;
  head: Head; bodyShape: Body; hairStyle: Hair; eyes: Eyes; mouth: Mouth; extra: Extra;
  left: Drink; right: Drink; pose: Pose;
};

const INK = '#141218';

function headPath(h: Head) {
  switch (h) {
    case 'circle': return '<circle cx="50" cy="38" r="14"/>';
    case 'squircle': return '<rect x="36" y="24" width="28" height="28" rx="9"/>';
    case 'oval': return '<ellipse cx="50" cy="38" rx="12.5" ry="15.5"/>';
    case 'hex': return '<polygon points="50,22 64,30 64,46 50,54 36,46 36,30"/>';
    case 'drop': return '<path d="M50 22 C58 22 64 30 64 39 C64 47 58 53 50 53 C42 53 36 47 36 39 C36 30 42 22 50 22 Z"/>';
    default: return '<path d="M37 34 C36 25 46 22 52 24 C60 23 66 30 64 38 C66 46 59 54 50 53 C41 54 34 46 37 34 Z"/>';
  }
}

function hairBack(s: AvatarSpec) {
  const c = s.hair;
  if (s.hairStyle === 'long') return `<path d="M34 34 C33 18 67 18 66 34 L69 64 Q50 70 31 64 Z" fill="${c}"/>`;
  if (s.hairStyle === 'pony') return `<path d="M62 30 C76 32 76 54 69 62 C67 50 64 41 60 36 Z" fill="${c}"/>`;
  if (s.hairStyle === 'bob') return `<path d="M33 36 C32 20 68 20 67 36 L67 51 Q50 55 33 51 Z" fill="${c}"/>`;
  return '';
}

function hairFront(s: AvatarSpec) {
  const c = s.hair;
  switch (s.hairStyle) {
    case 'cap': return `<path d="M35 32 C36 19 64 19 65 32 Z" fill="${s.acc}"/><path d="M50 31 H73 Q73 35 64 35 H50 Z" fill="${s.acc}"/>`;
    case 'spikes': return `<path d="M36 31 L37 18 L43 25 L46 14 L51 24 L56 13 L58 24 L64 18 L64 31 Z" fill="${c}"/>`;
    case 'mohawk': return `<path d="M46 30 C45 17 48 11 50 8 C52 11 55 17 54 30 Z" fill="${s.acc}"/>`;
    case 'beanie': return `<path d="M35 31 C35 16 65 16 65 31 Z" fill="${s.acc}"/><rect x="34" y="27" width="32" height="6" rx="2.5" fill="${s.acc}" opacity=".8"/>`;
    case 'curly': return `<g fill="${c}"><circle cx="39" cy="27" r="5"/><circle cx="45" cy="22" r="5.5"/><circle cx="52" cy="21" r="5.5"/><circle cx="59" cy="24" r="5"/><circle cx="63" cy="30" r="4"/><circle cx="37" cy="33" r="3.5"/></g>`;
    case 'part': return `<path d="M35 33 C34 20 46 18 52 20 C61 19 66 25 65 33 C60 27 52 26 46 27 C42 28 38 30 35 33 Z" fill="${c}"/>`;
    case 'slick': return `<path d="M35 32 C34 18 62 16 66 28 C62 24 54 23 46 25 C41 26 37 29 35 32 Z" fill="${c}"/><path d="M44 21 Q54 18 62 23" stroke="#fff" stroke-width="1" fill="none" opacity=".35"/>`;
    case 'buzz': return `<path d="M36 31 C36 20 64 20 64 31 C58 27 42 27 36 31 Z" fill="${c}" opacity=".85"/>`;
    case 'long': case 'bob': return `<path d="M35 33 C35 20 65 20 65 33 C58 26 50 25 42 28 Z" fill="${c}"/>`;
    case 'bun': return `<circle cx="50" cy="15" r="6" fill="${c}"/><path d="M35 33 C35 20 65 20 65 33 C58 26 42 26 35 33 Z" fill="${c}"/>`;
    case 'pony': return `<path d="M35 33 C35 20 65 20 65 33 C58 26 46 26 35 33 Z" fill="${c}"/>`;
    default: return `<path d="M42 27 Q46 24 50 25" stroke="#fff" stroke-width="1.4" fill="none" opacity=".4" stroke-linecap="round"/>`;
  }
}

function eyes(s: AvatarSpec) {
  switch (s.eyes) {
    case 'shades': return `<path d="M37 34 H63 V37 Q63 42 57.5 42 Q52 42 51.5 37 H48.5 Q48 42 42.5 42 Q37 42 37 37 Z" fill="${INK}"/><path d="M39.5 35.5 L43 35.5" stroke="#fff" stroke-width="1" opacity=".5"/>`;
    case 'round': return `<circle cx="44" cy="38" r="4.6" fill="${s.acc}"/><circle cx="56" cy="38" r="4.6" fill="${s.acc}"/><path d="M48.6 38 H51.4" stroke="${INK}" stroke-width="1.3"/><circle cx="42.6" cy="36.6" r="1.2" fill="#fff" opacity=".7"/><circle cx="54.6" cy="36.6" r="1.2" fill="#fff" opacity=".7"/>`;
    case 'visor': return `<rect x="36" y="33.5" width="28" height="8" rx="4" fill="${s.acc}"/><rect x="38" y="35" width="24" height="1.4" rx=".7" fill="#fff" opacity=".6"/>`;
    case 'chill': return `<path d="M41.5 38.5 H47.5 M52.5 38.5 H58.5" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/><path d="M41.5 36 Q44.5 35 47.5 36 M52.5 36 Q55.5 35 58.5 36" stroke="${INK}" stroke-width="1" fill="none" opacity=".6"/>`;
    case 'wink': return `<circle cx="45" cy="38" r="1.7" fill="${INK}"/><path d="M52.5 38.5 Q55.5 36 58.5 38.5" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    case 'laugh': return `<path d="M42 39 Q45 35.5 48 39 M52 39 Q55 35.5 58 39" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    default: return `<circle cx="45" cy="38" r="1.7" fill="${INK}"/><circle cx="55" cy="38" r="1.7" fill="${INK}"/>`;
  }
}

function mouth(m: Mouth) {
  switch (m) {
    case 'laugh': return `<path d="M44 44 Q50 53 56 44 Z" fill="${INK}"/><path d="M46.5 48.5 Q50 50.5 53.5 48.5" stroke="#ff5d7a" stroke-width="2" fill="none"/>`;
    case 'grin': return `<path d="M44 44 Q50 50 56 44 Z" fill="${INK}"/><path d="M45.5 44.6 H54.5" stroke="#fff" stroke-width="1.3"/>`;
    case 'whoo': return `<ellipse cx="50" cy="46.5" rx="2.4" ry="3" fill="${INK}"/>`;
    case 'flat': return `<path d="M46 46 H54" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
    default: return `<path d="M45 45.5 Q51 48 55.5 44" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  }
}

function faceExtra(s: AvatarSpec) {
  switch (s.extra) {
    case 'beard': return `<path d="M36.5 41 C37 52 43 56.5 50 56.5 C57 56.5 63 52 63.5 41 C60 47.5 56 49 50 49 C44 49 40 47.5 36.5 41 Z" fill="${s.hair}"/>`;
    case 'stubble': return `<path d="M37.5 43 C39 51 44 54.5 50 54.5 C56 54.5 61 51 62.5 43 C59 48.5 55 49.5 50 49.5 C45 49.5 41 48.5 37.5 43 Z" fill="${s.hair}" opacity=".35"/>`;
    case 'stache': return `<path d="M44 43.2 Q47 41 50 43 Q53 41 56 43.2 Q53 44.6 50 43.8 Q47 44.6 44 43.2 Z" fill="${s.hair}"/>`;
    case 'phones': return `<path d="M35 38 C35 21 65 21 65 38" stroke="${s.acc}" stroke-width="3" fill="none"/><rect x="31" y="34" width="6" height="10" rx="3" fill="${s.acc}"/><rect x="63" y="34" width="6" height="10" rx="3" fill="${s.acc}"/>`;
    case 'earrings': return `<circle cx="36" cy="46" r="2.4" fill="none" stroke="#ffd34d" stroke-width="1.3"/><circle cx="64" cy="46" r="2.4" fill="none" stroke="#ffd34d" stroke-width="1.3"/>`;
    case 'band': return `<rect x="35" y="26" width="30" height="4.5" rx="2" fill="${s.acc}"/>`;
    default: return '';
  }
}

function bodyPath(s: AvatarSpec) {
  const b = s.body, a = s.acc;
  switch (s.bodyShape) {
    case 'jacket': return `<path d="M22 106 L26 68 Q29 59 41 57 L50 72 L59 57 Q71 59 74 68 L78 106 Z" fill="${b}"/><path d="M41 57 L50 72 L59 57 Q50 60 41 57 Z" fill="${a}"/><path d="M41 57 L46 66 L43 69 M59 57 L54 66 L57 69" stroke="#000" stroke-opacity=".35" stroke-width="1.2" fill="none"/>`;
    case 'hoodie': return `<path d="M23 106 L27 66 Q31 57 50 56 Q69 57 73 66 L77 106 Z" fill="${b}"/><path d="M40 57 Q50 64 60 57" stroke="#000" stroke-opacity=".3" stroke-width="2.5" fill="none"/><path d="M46 62 V72 M54 62 V72" stroke="${a}" stroke-width="1.3"/>`;
    case 'shirt': return `<path d="M23 106 L27 66 Q30 58 43 56 L50 64 L57 56 Q70 58 73 66 L77 106 Z" fill="${b}"/><path d="M43 56 L50 64 L45 66 Z M57 56 L50 64 L55 66 Z" fill="${a}"/><path d="M50 64 V106" stroke="#000" stroke-opacity=".25" stroke-width="1"/>`;
    case 'tank': return `<path d="M33 106 L34 64 Q38 58 42 58 Q50 66 58 58 Q62 58 66 64 L67 106 Z" fill="${b}"/>`;
    case 'dress': return `<path d="M36 62 Q50 70 64 62 L64 72 L80 106 H20 L36 72 Z" fill="${b}"/><path d="M39 62 L41 56 M61 62 L59 56" stroke="${b}" stroke-width="1.6"/>`;
    default: return `<path d="M24 106 L28 65 Q32 57 43 56 Q50 61 57 56 Q68 57 72 65 L76 106 Z" fill="${b}"/>`;
  }
}

function drink(d: Drink, x: number, y: number) {
  const t = (s: string) => `<g transform="translate(${x} ${y})">${s}</g>`;
  const glass = 'fill="#e8f4ff" fill-opacity=".28" stroke="#fff" stroke-opacity=".75" stroke-width=".9"';
  switch (d) {
    case 'beer': return t(`<rect x="-1.9" y="-19" width="3.8" height="6" rx="1" fill="#5a3410"/><rect x="-2.1" y="-20" width="4.2" height="1.6" rx=".6" fill="#ffd34d"/><path d="M-1.9 -13 Q-4.6 -11 -4.6 -8 V3 Q-4.6 4.5 -3 4.5 H3 Q4.6 4.5 4.6 3 V-8 Q4.6 -11 1.9 -13 Z" fill="#8a4b12"/><rect x="-4.6" y="-5" width="9.2" height="5" fill="#f4e3b5"/><path d="M-3 -9 V2" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>`);
    case 'pint': return t(`<path d="M-5.5 -13 H5.5 L4.5 4 H-4.5 Z" fill="#f2a516"/><path d="M-5.9 -16 Q-3 -18 0 -16.5 Q3 -18 5.9 -16 V-12.5 H-5.9 Z" fill="#fff8e7"/><path d="M-5.5 -13 H5.5 L4.5 4 H-4.5 Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".9"/><path d="M-3 -10 V1" stroke="#fff" stroke-opacity=".4" stroke-width="1"/>`);
    case 'whisky': return t(`<path d="M-6 -6 H6 L5.3 3.5 H-5.3 Z" ${glass}/><path d="M-5.6 -2 H5.6 L5.3 3.5 H-5.3 Z" fill="#c8741e"/><rect x="-3.6" y="-4.6" width="3.6" height="3.6" rx=".8" fill="#fff" fill-opacity=".7" transform="rotate(-12)"/><rect x="0.6" y="-4" width="3.2" height="3.2" rx=".8" fill="#fff" fill-opacity=".6" transform="rotate(10)"/>`);
    case 'martini': return t(`<path d="M-7.5 -14 H7.5 L0 -5 Z" ${glass}/><path d="M-5.5 -11.6 H5.5 L0 -5 Z" fill="#cfe9d4" fill-opacity=".85"/><circle cx="1.6" cy="-9.5" r="1.6" fill="#6aa84f"/><path d="M-3 -6 L4 -14" stroke="#ffd34d" stroke-width=".8"/><path d="M0 -5 V3 M-3.5 3.5 H3.5" stroke="#fff" stroke-opacity=".85" stroke-width="1.2" stroke-linecap="round"/>`);
    case 'wine': return t(`<path d="M-5 -15 H5 Q5.5 -7 0 -5 Q-5.5 -7 -5 -15 Z" ${glass}/><path d="M-5.2 -10.5 H5.2 Q5 -6.6 0 -5.6 Q-5 -6.6 -5.2 -10.5 Z" fill="#8e1238"/><path d="M0 -5 V3 M-3.5 3.5 H3.5" stroke="#fff" stroke-opacity=".85" stroke-width="1.2" stroke-linecap="round"/>`);
    case 'bubbly': return t(`<path d="M-2.8 -18 H2.8 L2.2 -5 Q0 -3.6 -2.2 -5 Z" ${glass}/><path d="M-2.6 -14 H2.6 L2.2 -5 Q0 -3.6 -2.2 -5 Z" fill="#f6d365"/><circle cx="-.8" cy="-10" r=".6" fill="#fff"/><circle cx=".9" cy="-7.5" r=".5" fill="#fff"/><circle cx="0" cy="-12.3" r=".5" fill="#fff"/><path d="M0 -4.4 V3 M-3 3.5 H3" stroke="#fff" stroke-opacity=".85" stroke-width="1.1" stroke-linecap="round"/>`);
    case 'shot': return t(`<path d="M-4 -5 H4 L3.2 3.5 H-3.2 Z" ${glass}/><path d="M-3.8 -2.6 H3.8 L3.2 3.5 H-3.2 Z" fill="#e8b04a"/><path d="M-4.5 -6.5 L-1 -9 L2.5 -6.5 Z" fill="#c5e86c"/>`);
    case 'can': return t(`<rect x="-4.5" y="-12" width="9" height="16" rx="2.4" fill="#16161c"/><rect x="-4.5" y="-8" width="9" height="6" fill="#ff2e88"/><path d="M-2.5 -5 H2.5" stroke="#fff" stroke-width="1.2"/><rect x="-3" y="-13.2" width="6" height="2" rx="1" fill="#c9ccd3"/>`);
    default: return t(`<path d="M-4.5 -14 H4.5 L4 4 H-4 Z" ${glass}/><path d="M-4.3 -9 H4.3 L4 4 H-4 Z" fill="#ff5fa2"/><path d="M-4.2 -3 H4.2 L4 4 H-4 Z" fill="#ffb347"/><path d="M1.5 -14 L4 -21" stroke="#00e5ff" stroke-width="1.4"/><circle cx="-2.5" cy="-14.5" r="1.8" fill="#ff7a00"/>`);
  }
}

function seeded(n: number) { let x = n || 1; return () => (x = (x * 16807) % 2147483647) / 2147483647; }

export function avatarSvg(s: AvatarSpec, uid = 'a'): string {
  const up = s.pose === 'up';
  const L = up ? { x: 21, y: 44 } : { x: 18, y: 60 }, R = up ? { x: 79, y: 44 } : { x: 82, y: 60 };
  const r = seeded([...s.glow + s.acc + s.body].reduce((a, c) => a + c.charCodeAt(0) * 31, 7));
  const confetti = Array.from({ length: 7 }, () => {
    const x = 8 + r() * 84, y = 6 + r() * 40, w = 1.4 + r() * 1.6, rot = r() * 180;
    const col = [s.acc, s.glow, '#ffffff', '#ffd34d'][Math.floor(r() * 4)];
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(w * 2).toFixed(1)}" rx=".5" fill="${col}" opacity=".8" transform="rotate(${rot.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }).join('');
  const sh = s.bodyShape === 'tank' ? { l: 35, r: 65 } : s.bodyShape === 'dress' ? { l: 37, r: 63 } : { l: 30, r: 70 };
  const armCol = s.bodyShape === 'tank' || s.bodyShape === 'dress' ? s.skin : s.body;
  const armL = up ? `M${sh.l + 1} 65 Q${L.x - 2} 66 ${L.x} ${L.y + 2}` : `M${sh.l + 1} 66 Q${L.x + 6} 70 ${L.x} ${L.y + 2}`;
  const armR = up ? `M${sh.r - 1} 65 Q${R.x + 2} 66 ${R.x} ${R.y + 2}` : `M${sh.r - 1} 66 Q${R.x - 6} 70 ${R.x} ${R.y + 2}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<defs><clipPath id="${uid}c"><circle cx="50" cy="50" r="50"/></clipPath>` +
    `<radialGradient id="${uid}g" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="${s.glow}" stop-opacity=".95"/><stop offset=".55" stop-color="${s.glow}" stop-opacity=".35"/><stop offset="1" stop-color="#0b0914" stop-opacity="0"/></radialGradient></defs>` +
    `<g clip-path="url(#${uid}c)">` +
    `<rect width="100" height="100" fill="#0d0a17"/><rect width="100" height="100" fill="url(#${uid}g)"/>` +
    `<path d="M14 -4 L36 -4 L62 110 L40 110 Z" fill="#fff" opacity=".06"/><path d="M70 -4 L84 -4 L44 110 L32 110 Z" fill="${s.acc}" opacity=".08"/>` +
    confetti +
    `<g transform="translate(50 39) scale(.86) translate(-50 -38)">${hairBack(s)}</g>` +
    `<rect x="46.2" y="49" width="7.6" height="9" rx="3" fill="${s.skin}"/>` +
    bodyPath(s) +
    (s.extra === 'chain' ? `<path d="M43 58 Q50 67 57 58" stroke="#ffd34d" stroke-width="1.6" fill="none"/><circle cx="50" cy="63.5" r="2" fill="#ffd34d"/>` : '') +
    `<path d="${armL}" stroke="${armCol}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
    `<path d="${armR}" stroke="${armCol}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
    drink(s.left, L.x, L.y) + drink(s.right, R.x, R.y) +
    `<circle cx="${L.x}" cy="${L.y + 1}" r="3.5" fill="${s.skin}"/><circle cx="${R.x}" cy="${R.y + 1}" r="3.5" fill="${s.skin}"/>` +
    `<g transform="translate(50 39) scale(.86) translate(-50 -38)">` +
    `<g fill="${s.skin}">${headPath(s.head)}</g>` +
    hairFront(s) + eyes(s) + mouth(s.mouth) + faceExtra(s) +
    `</g></g></svg>`;
}

const S = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#6b3e1f', '#a86b3c', '#ffd9b3'];

// 24 characters: 18 male, 6 female (index 3, 8, 12, 16, 19, 22).
export const AVATARS: AvatarSpec[] = [
  { glow: '#ff2e88', skin: S[1], body: '#15151b', hair: '#121212', acc: '#ffffff', head: 'circle', bodyShape: 'jacket', hairStyle: 'slick', eyes: 'shades', mouth: 'smirk', extra: 'stubble', left: 'whisky', right: 'beer', pose: 'up' },
  { glow: '#00d1ff', skin: S[0], body: '#1d2b53', hair: '#111', acc: '#00d1ff', head: 'squircle', bodyShape: 'tee', hairStyle: 'buzz', eyes: 'chill', mouth: 'grin', extra: 'chain', left: 'pint', right: 'pint', pose: 'up' },
  { glow: '#a855f7', skin: S[2], body: '#2a1446', hair: '#2b1a10', acc: '#c6ff00', head: 'oval', bodyShape: 'hoodie', hairStyle: 'mohawk', eyes: 'visor', mouth: 'whoo', extra: 'none', left: 'shot', right: 'can', pose: 'up' },
  { glow: '#ff5fa2', skin: S[3], body: '#111', hair: '#3b1f12', acc: '#ff5fa2', head: 'drop', bodyShape: 'dress', hairStyle: 'long', eyes: 'wink', mouth: 'laugh', extra: 'earrings', left: 'bubbly', right: 'bubbly', pose: 'up' },
  { glow: '#ff7a00', skin: S[4], body: '#1a1a1a', hair: '#0e0e0e', acc: '#ff7a00', head: 'hex', bodyShape: 'shirt', hairStyle: 'beanie', eyes: 'shades', mouth: 'laugh', extra: 'beard', left: 'beer', right: 'beer', pose: 'up' },
  { glow: '#22d3ee', skin: S[5], body: '#7c1d3f', hair: '#141414', acc: '#22d3ee', head: 'blob', bodyShape: 'shirt', hairStyle: 'curly', eyes: 'round', mouth: 'grin', extra: 'none', left: 'highball', right: 'whisky', pose: 'out' },
  { glow: '#facc15', skin: S[1], body: '#0f172a', hair: '#151515', acc: '#facc15', head: 'circle', bodyShape: 'jacket', hairStyle: 'part', eyes: 'chill', mouth: 'smirk', extra: 'stache', left: 'martini', right: 'whisky', pose: 'out' },
  { glow: '#f43f5e', skin: S[6], body: '#1f2937', hair: '#5c3317', acc: '#fb7185', head: 'squircle', bodyShape: 'hoodie', hairStyle: 'bald', eyes: 'laugh', mouth: 'laugh', extra: 'beard', left: 'pint', right: 'shot', pose: 'up' },
  { glow: '#c026d3', skin: S[2], body: '#d946ef', hair: '#111', acc: '#67e8f9', head: 'oval', bodyShape: 'tank', hairStyle: 'bun', eyes: 'shades', mouth: 'smirk', extra: 'earrings', left: 'highball', right: 'martini', pose: 'up' },
  { glow: '#10b981', skin: S[0], body: '#111827', hair: '#0b0b0b', acc: '#34d399', head: 'hex', bodyShape: 'tee', hairStyle: 'cap', eyes: 'dots', mouth: 'grin', extra: 'phones', left: 'can', right: 'beer', pose: 'out' },
  { glow: '#3b82f6', skin: S[3], body: '#991b1b', hair: '#3b2414', acc: '#93c5fd', head: 'drop', bodyShape: 'jacket', hairStyle: 'spikes', eyes: 'shades', mouth: 'whoo', extra: 'none', left: 'shot', right: 'shot', pose: 'up' },
  { glow: '#f97316', skin: S[4], body: '#14532d', hair: '#0e0e0e', acc: '#fde047', head: 'circle', bodyShape: 'shirt', hairStyle: 'curly', eyes: 'wink', mouth: 'laugh', extra: 'beard', left: 'pint', right: 'highball', pose: 'up' },
  { glow: '#e11d48', skin: S[1], body: '#e11d48', hair: '#121212', acc: '#ffd34d', head: 'blob', bodyShape: 'dress', hairStyle: 'pony', eyes: 'chill', mouth: 'smirk', extra: 'earrings', left: 'wine', right: 'wine', pose: 'out' },
  { glow: '#8b5cf6', skin: S[5], body: '#0b1324', hair: '#2b1a10', acc: '#a78bfa', head: 'squircle', bodyShape: 'hoodie', hairStyle: 'beanie', eyes: 'round', mouth: 'flat', extra: 'stache', left: 'can', right: 'can', pose: 'out' },
  { glow: '#06b6d4', skin: S[6], body: '#164e63', hair: '#d6a35c', acc: '#ffffff', head: 'oval', bodyShape: 'shirt', hairStyle: 'slick', eyes: 'chill', mouth: 'grin', extra: 'none', left: 'bubbly', right: 'whisky', pose: 'up' },
  { glow: '#ef4444', skin: S[2], body: '#0a0a0a', hair: '#111', acc: '#ef4444', head: 'hex', bodyShape: 'jacket', hairStyle: 'mohawk', eyes: 'shades', mouth: 'grin', extra: 'chain', left: 'beer', right: 'shot', pose: 'up' },
  { glow: '#14b8a6', skin: S[4], body: '#f5f5f5', hair: '#111', acc: '#2dd4bf', head: 'circle', bodyShape: 'tank', hairStyle: 'bob', eyes: 'laugh', mouth: 'laugh', extra: 'earrings', left: 'martini', right: 'highball', pose: 'up' },
  { glow: '#eab308', skin: S[0], body: '#312e81', hair: '#111', acc: '#fde047', head: 'drop', bodyShape: 'tee', hairStyle: 'bald', eyes: 'visor', mouth: 'smirk', extra: 'phones', left: 'whisky', right: 'can', pose: 'out' },
  { glow: '#ec4899', skin: S[1], body: '#0f0f14', hair: '#111', acc: '#f472b6', head: 'blob', bodyShape: 'jacket', hairStyle: 'spikes', eyes: 'wink', mouth: 'grin', extra: 'beard', left: 'pint', right: 'bubbly', pose: 'up' },
  { glow: '#22c55e', skin: S[3], body: '#14532d', hair: '#5c3317', acc: '#bef264', head: 'squircle', bodyShape: 'dress', hairStyle: 'long', eyes: 'shades', mouth: 'smirk', extra: 'none', left: 'highball', right: 'shot', pose: 'up' },
  { glow: '#38bdf8', skin: S[5], body: '#1e293b', hair: '#111', acc: '#38bdf8', head: 'oval', bodyShape: 'hoodie', hairStyle: 'cap', eyes: 'laugh', mouth: 'whoo', extra: 'stubble', left: 'beer', right: 'pint', pose: 'up' },
  { glow: '#d946ef', skin: S[4], body: '#3b0764', hair: '#111', acc: '#f0abfc', head: 'hex', bodyShape: 'shirt', hairStyle: 'buzz', eyes: 'round', mouth: 'grin', extra: 'band', left: 'martini', right: 'shot', pose: 'out' },
  { glow: '#f59e0b', skin: S[2], body: '#111', hair: '#1b1b1f', acc: '#fbbf24', head: 'circle', bodyShape: 'tank', hairStyle: 'bun', eyes: 'wink', mouth: 'laugh', extra: 'earrings', left: 'bubbly', right: 'wine', pose: 'up' },
  { glow: '#6366f1', skin: S[6], body: '#7f1d1d', hair: '#5c3317', acc: '#c7d2fe', head: 'drop', bodyShape: 'jacket', hairStyle: 'part', eyes: 'dots', mouth: 'smirk', extra: 'beard', left: 'whisky', right: 'whisky', pose: 'out' },
];

export const avatarKey = (i: number) => `av:${i}`;
export function avatarIndex(v: string | null | undefined): number | null {
  const m = /^av:(\d+)$/.exec(v ?? '');
  return m && AVATARS[Number(m[1])] ? Number(m[1]) : null;
}
const cache = new Map<number, string>();
export function avatarUri(i: number) {
  if (!cache.has(i)) cache.set(i, 'data:image/svg+xml;utf8,' + encodeURIComponent(avatarSvg(AVATARS[i])));
  return cache.get(i)!;
}
