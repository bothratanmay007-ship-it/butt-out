import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';
import { copyFileSync } from 'node:fs';
copyFileSync('src/avatars.ts', '/tmp/avatars.ts');
const { AVATARS, avatarSvg } = await import('/tmp/avatars.ts');
const cols = 6, cell = 200, pad = 24;
const rows = Math.ceil(AVATARS.length / cols);
let body = '';
AVATARS.forEach((a, i) => {
  const x = pad + (i % cols) * (cell + pad), y = pad + Math.floor(i / cols) * (cell + pad);
  const inner = avatarSvg(a, 'a'+i).replace('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">', '').replace(/<\/svg>$/, '');
  body += `<g transform="translate(${x} ${y}) scale(2)">${inner}</g>`;
});
const W = pad + cols * (cell + pad), H = pad + rows * (cell + pad);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#111"/>${body}</svg>`;
writeFileSync('/tmp/avatars.png', new Resvg(svg).render().asPng());
console.log('ok', AVATARS.length);
