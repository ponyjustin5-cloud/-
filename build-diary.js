/**
 * 《武林风云录 · 江湖日记版》打包脚本（纯 Node，不依赖 PowerShell）
 * 用法：在 diary 目录执行  node build-diary.js
 * 产物：
 *   武林风云录_日记随身版.html —— 单文件离线版，双击即用
 *   deploy/                    —— 可直接上传 Cloudflare Pages / EdgeOne Pages 的 PWA 目录
 * 图片取自 assets/（压缩封面、图标、sw.js 模板），没有时回退到上一级目录的 build/ 与 deploy/。
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PARENT = path.join(ROOT, '..');
const DEPLOY = path.join(ROOT, 'deploy');
const OUT_PORTABLE = path.join(ROOT, '武林风云录_日记随身版.html');

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pick = (...cands) => cands.find((p) => fs.existsSync(p));
const dataUri = (file, mime) => `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;

const A = path.join(ROOT, 'assets');
const coverFile = pick(path.join(A, 'cover.min.jpg'), path.join(PARENT, 'build', 'cover.min.jpg'), path.join(ROOT, 'cover.jpg'));
const icon64 = pick(path.join(A, 'icon-64.png'), path.join(PARENT, 'build', 'icon-64.png'));
const icon192 = pick(path.join(A, 'icon-192.png'), path.join(PARENT, 'deploy', 'icon-192.png'));
const icon512 = pick(path.join(A, 'icon-512.png'), path.join(PARENT, 'deploy', 'icon-512.png'));
const swTemplate = pick(path.join(A, 'sw.js'), path.join(PARENT, 'deploy', 'sw.js'));

function buildHtml({ coverUri, iconHref, title, extraHead = '', extraBodyEnd = '' }) {
  let html = read('index.html');
  const css = read('style.css') + '\n' + read('diary.css');
  const js = read('app.js').replace(/<\/script/gi, '<\\/script');
  html = html.replace(/\s*<link rel="preconnect"[^>]*>/g, '');
  html = html.replace(/\s*<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');
  html = html.replace(/(<meta name="theme-color" content="[^"]*" \/>)/, (m) => m + extraHead);
  html = html.replace('<link rel="icon" href="./favicon.ico" />', () => `<link rel="icon" type="image/png" href="${iconHref}" />`);
  html = html.replace('<link rel="stylesheet" href="./style.css" />', () => `<style>\n${css}\n</style>`);
  html = html.replace(/\s*<link rel="stylesheet" href="\.\/diary\.css" \/>/, '');
  html = html.replace('<script src="./app.js" defer></script>', () => `<script>\n${js}\n</script>${extraBodyEnd}`);
  html = html.replace('src="./cover.jpg"', () => `src="${coverUri}"`);
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`);
  return html;
}

const coverUri = dataUri(coverFile, 'image/jpeg');

const portable = buildHtml({ coverUri, iconHref: dataUri(icon64, 'image/png'), title: '武林风云录 · 江湖日记（随身版）' });
const leftovers = [/href="\.\//, /src="\.\//, /fonts\.googleapis/, /src="https?:/].filter((re) => re.test(portable));
if (leftovers.length) throw new Error('随身版仍残留外部引用：' + leftovers.join(', '));
fs.writeFileSync(OUT_PORTABLE, portable, 'utf8');

fs.mkdirSync(DEPLOY, { recursive: true });
const head = [
  '',
  '  <meta name="mobile-web-app-capable" content="yes" />',
  '  <meta name="apple-mobile-web-app-capable" content="yes" />',
  '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '  <meta name="apple-mobile-web-app-title" content="武林风云录" />',
  '  <link rel="manifest" href="./manifest.json" />',
  '  <link rel="apple-touch-icon" sizes="192x192" href="./icon-192.png" />'
].join('\n');
const swReg = `
  <script>
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {}); });
    }
  </script>`;
fs.writeFileSync(path.join(DEPLOY, 'index.html'), buildHtml({ coverUri, iconHref: './icon-192.png', title: '武林风云录', extraHead: head, extraBodyEnd: swReg }), 'utf8');
fs.copyFileSync(icon192, path.join(DEPLOY, 'icon-192.png'));
fs.copyFileSync(icon512, path.join(DEPLOY, 'icon-512.png'));
fs.writeFileSync(
  path.join(DEPLOY, 'manifest.json'),
  JSON.stringify(
    {
      name: '武林风云录',
      short_name: '武林风云录',
      description: '把每天的日记写成一回江湖',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#0d0d0d',
      theme_color: '#0d0d0d',
      icons: [
        { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
      ]
    },
    null,
    2
  ) + '\n'
);
const ver = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 12);
const swSrc = fs.readFileSync(swTemplate, 'utf8').replace(/wulin-fengyunlu-\d+/, `wulin-fengyunlu-diary-${ver}`).replace("k.startsWith('wulin-fengyunlu-')", "k.startsWith('wulin-fengyunlu-')");
fs.writeFileSync(path.join(DEPLOY, 'sw.js'), swSrc, 'utf8');

const kb = (p) => `${(fs.statSync(p).size / 1024).toFixed(1)} KB`;
console.log(`随身版：${OUT_PORTABLE}（${kb(OUT_PORTABLE)}）`);
console.log(`部署目录：${DEPLOY}`);
