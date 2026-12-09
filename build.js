/**
 * 《武林风云录》打包脚本
 * 用法：在项目目录执行  node build.js
 * 产物：
 *   1) 武林风云录_随身版.html —— 单文件纯离线随身版（封面压缩内联 Base64，零外部依赖）
 *   2) deploy/               —— 可直接拖拽上传至 Cloudflare Pages / EdgeOne Pages 的标准 PWA 静态目录
 *      ├── index.html
 *      ├── manifest.json
 *      ├── sw.js
 *      ├── icon-192.png
 *      └── icon-512.png
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const CACHE = path.join(ROOT, 'build');
const DEPLOY = path.join(ROOT, 'deploy');
const OUT_PORTABLE = path.join(ROOT, '武林风云录_随身版.html');

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 1. 压缩封面（640px 宽 JPEG 80），并从 cover.jpg 居中裁剪生成 64 / 192 / 512 正方形 PNG 图标
function buildImages() {
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(DEPLOY, { recursive: true });

  const coverIn = path.join(ROOT, 'cover.jpg');
  const coverOut = path.join(CACHE, 'cover.min.jpg');
  const icon64Out = path.join(CACHE, 'icon-64.png');
  const icon192Out = path.join(DEPLOY, 'icon-192.png');
  const icon512Out = path.join(DEPLOY, 'icon-512.png');

  const esc = (p) => p.replace(/'/g, "''");

  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${esc(coverIn)}')

# --- cover.min.jpg (640px wide, quality 80) ---
$w = [Math]::Min(640, $src.Width)
$h = [int][Math]::Round($src.Height * $w / $src.Width)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($src, 0, 0, $w, $h)
$g.Dispose()
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]80)
$bmp.Save('${esc(coverOut)}', $codec, $ep)
$bmp.Dispose()

# --- Center-cropped square icons (192x192, 512x512, 64x64) ---
$side = [Math]::Min($src.Width, $src.Height)
$sx = [int][Math]::Floor(($src.Width - $side) / 2)
$sy = [int][Math]::Floor(($src.Height - $side) / 2)
$srcRect = New-Object System.Drawing.Rectangle($sx, $sy, $side, $side)

function Save-CenterSquareIcon([int]$size, [string]$outPath) {
  $ib = New-Object System.Drawing.Bitmap($size, $size)
  $ig = [System.Drawing.Graphics]::FromImage($ib)
  $ig.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $ig.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $ig.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $dstRect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
  $ig.DrawImage($src, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $ig.Dispose()
  $ib.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $ib.Dispose()
}

Save-CenterSquareIcon 64 '${esc(icon64Out)}'
Save-CenterSquareIcon 192 '${esc(icon192Out)}'
Save-CenterSquareIcon 512 '${esc(icon512Out)}'
$src.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'inherit' });
  return { coverOut, icon64Out, icon192Out, icon512Out };
}

function toDataUri(file, mime) {
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function buildCoreHtml({ coverUri, iconUri, title, extraHead = '', extraBodyEnd = '', themeColor = '#0b0a09' }) {
  let html = read('index.html');
  const css = read('style.css');
  const js = read('app.js').replace(/<\/script/gi, '<\\/script');

  // 去掉 Google Fonts（离线/弱网秒开，不阻塞首屏）
  html = html.replace(/\s*<link rel="preconnect"[^>]*>/g, '');
  html = html.replace(/\s*<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');

  html = html.replace(
    /<meta name="theme-color" content="[^"]*" \/>/,
    () => `<meta name="theme-color" content="${themeColor}" />${extraHead}`
  );
  html = html.replace('<link rel="icon" href="./favicon.ico" />', () => `<link rel="icon" type="image/png" href="${iconUri}" />`);
  html = html.replace('<link rel="stylesheet" href="./style.css" />', () => `<style>\n${css}\n</style>`);
  html = html.replace('<script src="./app.js" defer></script>', () => `<script>\n${js}\n</script>${extraBodyEnd}`);
  html = html.replace('src="./cover.jpg"', () => `src="${coverUri}"`);
  html = html.replace('<title>武林风云录 · 匪刺</title>', () => `<title>${title}</title>`);

  return html;
}

function buildDeployManifest() {
  const manifest = {
    name: '武林风云录',
    short_name: '武林风云录',
    description: '武林第一「匪刺」· 交互式 3D 立体古籍随笔录',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#0d0d0d',
    theme_color: '#0d0d0d',
    icons: [
      {
        src: './icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: './icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      }
    ]
  };
  return JSON.stringify(manifest, null, 2) + '\n';
}

function buildServiceWorker(cacheVersion) {
  return `/* 《武林风云录》极简 PWA Service Worker（网络优先 + 离线回退，避免缓存卡死更新） */
const CACHE_NAME = 'wulin-fengyunlu-${cacheVersion}';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('wulin-fengyunlu-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 网络优先：在线时总是拿到最新版本（防止再次部署后旧缓存卡死）；断网时平滑回退缓存
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});
`;
}

function build() {
  const { coverOut, icon64Out, icon192Out, icon512Out } = buildImages();
  const coverUri = toDataUri(coverOut, 'image/jpeg');
  const icon64Uri = toDataUri(icon64Out, 'image/png');

  // 1) 单文件随身版（纯离线零外部依赖）
  const portableHtml = buildCoreHtml({
    coverUri,
    iconUri: icon64Uri,
    title: '武林风云录 · 匪刺（随身版）'
  });

  const portableLeftovers = [
    /href="\.\//, /src="\.\//, /fonts\.googleapis/, /fonts\.gstatic/, /src="https?:/, /href="https?:/
  ].filter((re) => re.test(portableHtml));
  if (portableLeftovers.length) {
    throw new Error(`随身版仍残留外部引用：${portableLeftovers.map(String).join(', ')}`);
  }
  fs.writeFileSync(OUT_PORTABLE, portableHtml, 'utf8');

  // 2) deploy/ 标准 PWA 部署目录（支持安卓 Chrome 添加到主屏幕全屏运行）
  const pwaHeadTags = [
    '',
    '  <meta name="mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '  <meta name="apple-mobile-web-app-title" content="武林风云录" />',
    '  <link rel="manifest" href="./manifest.json" />',
    '  <link rel="apple-touch-icon" sizes="192x192" href="./icon-192.png" />'
  ].join('\n');

  const swRegisterScript = `
  <script>
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
      });
    }
  </script>`;

  const deployHtml = buildCoreHtml({
    coverUri,
    iconUri: './icon-192.png',
    title: '武林风云录',
    themeColor: '#0d0d0d',
    extraHead: pwaHeadTags,
    extraBodyEnd: swRegisterScript
  });

  const versionTag = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 12);
  fs.writeFileSync(path.join(DEPLOY, 'index.html'), deployHtml, 'utf8');
  fs.writeFileSync(path.join(DEPLOY, 'manifest.json'), buildDeployManifest(), 'utf8');
  fs.writeFileSync(path.join(DEPLOY, 'sw.js'), buildServiceWorker(versionTag), 'utf8');

  const kb = (p) => `${(fs.statSync(p).size / 1024).toFixed(1)} KB`;
  console.log(`封面压缩：${kb(path.join(ROOT, 'cover.jpg'))} -> ${kb(coverOut)}`);
  console.log(`随身版：${OUT_PORTABLE}（${kb(OUT_PORTABLE)}）`);
  console.log(`PWA 部署目录：${DEPLOY}`);
  ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png'].forEach((f) => {
    console.log(`  - ${f} (${kb(path.join(DEPLOY, f))})`);
  });
}

build();
