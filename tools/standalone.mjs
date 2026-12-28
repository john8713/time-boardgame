import { build } from 'esbuild'
import { readFileSync as read, readdirSync, writeFileSync } from 'node:fs'
const assets = {}
for (const key of [
  'rules.pdf',
  ...readdirSync('public/print').map((f) => 'print/' + f),
  ...readdirSync('public/art')
    .filter((f) => /^(pawn|mid|world|title)/.test(f))
    .map((f) => 'art/' + f),
])
  assets['./' + key] = read('public/' + key).toString('base64')
const css = read('public/style.css', 'utf8').replace(
  /fonts\/[a-z0-9-]+\.woff2/g,
  (f) => 'data:font/woff2;base64,' + read('public/' + f).toString('base64'),
)
const js = (
  await build({
    entryPoints: ['public/src/main.js'],
    bundle: true,
    format: 'esm',
    minify: true,
    write: false,
  })
).outputFiles[0].text
const prelude = `globalThis.TP_ASSETS=Object.fromEntries(Object.entries(${JSON.stringify(assets)}).map(([k,s])=>[k,URL.createObjectURL(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:k.endsWith('.pdf')?'application/pdf':'image/webp'}))]));`
const notices = ['vendor/Three-LICENSE.txt', 'vendor/Rapier-LICENSE.txt', 'fonts/Pretendard-LICENSE.txt', 'fonts/GowunBatang-LICENSE.txt']
  .map((f) => read('public/' + f, 'utf8'))
  .join('\n')
const html = read('public/index.html', 'utf8')
  .replace(
    'href="./icon.png"',
    'href="data:image/png;base64,' + read('public/icon.png').toString('base64') + '"',
  )
  .replace('<link rel="stylesheet" href="./style.css" />', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="./src/main.js"></script>',
    () =>
      '<script type="text/plain" id="licenses">' +
      notices +
      '</script><script type="module">' +
      prelude +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
writeFileSync(process.argv[2] || 'Time-Paradox-3D.html', html)
