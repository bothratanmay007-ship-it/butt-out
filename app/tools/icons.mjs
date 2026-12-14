import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';
const P = {
  body: 'M50 31 C58 38 59 52 50 63 C41 52 42 38 50 31 Z',
  left: 'M47 47 C37 45 25 37 15 21 C22 25 27 26 31 26 C26 22 23 16 23 9 C30 18 35 23 40 26 C37 21 37 15 39 10 C44 21 47 32 48 41 Z',
  right: 'M53 47 C63 45 75 37 85 21 C78 25 73 26 69 26 C74 22 77 16 77 9 C70 18 65 23 60 26 C63 21 63 15 61 10 C56 21 53 32 52 41 Z',
  head: 'M50 23 C53.5 23 56 25.5 56 29 C56 32.5 53.5 35 50 35 C46.5 35 44 32.5 44 29 C44 25.5 46.5 23 50 23 Z M50 24 C49 19 50.5 15 53 12 C52.5 16 53.5 19 55 21 Z',
  tail: 'M50 58 C57 66 61 77 59 91 C56 83 53 79 50.5 77 C51.5 82 51 87 50 93 C49 87 48.5 82 49.5 77 C47 79 44 83 41 91 C39 77 43 66 50 58 Z',
};
const bird = (s) => `<g fill="#fff" transform="translate(50 52) scale(${s}) translate(-50 -52)"><path d="${P.left}"/><path d="${P.right}"/><path d="${P.body}"/><path d="${P.head}"/><path d="${P.tail}"/></g>`;
const icon = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb21a"/><stop offset=".5" stop-color="#ff6a1a"/><stop offset="1" stop-color="#ff2d55"/></linearGradient><radialGradient id="h" cx=".5" cy=".38" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="url(#g)"/><rect width="100" height="100" fill="url(#h)"/>${bird(s)}</svg>`;
const drop = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#e8f3ff"/><path d="M50 16 C40 32 28 44 28 60 a22 22 0 0 0 44 0 C72 44 60 32 50 16Z" fill="#2f8cff"/></svg>`;
const out = (svg, size, file) => writeFileSync(file, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
out(icon(0.78), 180, 'public/apple-touch-icon.png');
out(icon(0.78), 192, 'public/icon-192.png');
out(icon(0.78), 512, 'public/icon-512.png');
out(icon(0.6), 512, 'public/icon-maskable-512.png');
out(icon(0.78), 1024, 'tools/icon-preview.png');
out(drop, 96, 'public/drop-96.png');
console.log('icons ok');
