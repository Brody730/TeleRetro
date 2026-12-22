// TeleRetro en tu casa: la página, las descargas, el control remoto y el APK.
// node servidor.js  [carpeta para las descargas, por ejemplo E:\TeleRetro]
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { control, cuerpo, direccion } = require('./control.js');
const web = path.join(__dirname, 'src/main/assets');
let destino, datos;       // carpetas: videos descargados y ajustes de esta compu
let compartir = false;    // si las otras teles del wifi pueden ver los videos de esta compu
let puede = false;        // si yt-dlp está instalado
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };
const tipo = f => TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream';

// ---- Descargas: una a la vez, con yt-dlp ----

const cola = []; // { id, titulo, avance, estado: 'espera' | 'baja' | 'error', detalle }

function siguiente() {
  const d = cola.find(x => x.estado === 'espera');
  if (!d || cola.some(x => x.estado === 'baja')) return;
  d.estado = 'baja';
  const p = spawn('yt-dlp', [
    '--no-playlist', '--newline', '--js-runtimes', 'node', '--match-filter', '!is_live',
    '--progress-template', 'download:avance %(progress._percent_str)s',
    '-S', 'vcodec:h264,res:1080,acodec:aac', '--merge-output-format', 'mp4', // lo que abre en cualquier Fire TV
    '--write-thumbnail', '--convert-thumbnails', 'jpg', '--windows-filenames',
    '-P', destino, '-P', 'temp:' + path.join(destino, '.bajando'), '-o', '%(channel)s/%(title).100B.%(ext)s',
    '--', 'https://www.youtube.com/watch?v=' + d.id,
  ]);
  const leer = datos => {
    for (const linea of String(datos).split('\n')) {
      const m = /avance\s+([\d.]+)%/.exec(linea);
      if (m) d.avance = Math.floor(m[1]);
      if (linea.startsWith('ERROR')) d.detalle = linea.trim();
    }
  };
  p.stdout.on('data', leer);
  p.stderr.on('data', leer);
  const fin = bien => {
    if (bien) cola.splice(cola.indexOf(d), 1); else d.estado = 'error';
    if (d.detalle) console.error(d.titulo, d.detalle);
    siguiente();
  };
  p.on('error', () => { d.detalle = 'Falta instalar yt-dlp.'; fin(false); });
  p.on('close', codigo => { if (d.estado === 'baja') fin(codigo === 0); });
}

function bajados(dir = destino, base = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => {
    if (f.name.startsWith('.')) return [];
    const ruta = base + f.name;
    return f.isDirectory() ? bajados(path.join(dir, f.name), ruta + '/') : /\.(mp4|m4v|webm|mkv|jpe?g|png)$/i.test(f.name) ? [ruta] : [];
  });
}

/** Con Range, para poder adelantar los videos. */
function mandar(q, r, f) {
  fs.stat(f, (error, s) => {
    if (error || !s.isFile()) return r.writeHead(404).end('No existe');
    const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''), de = m ? +m[1] : 0, a = m && m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1;
    if (de > a && s.size) return r.writeHead(416, { 'Content-Range': 'bytes */' + s.size }).end();
    r.writeHead(m ? 206 : 200, { 'Content-Type': tipo(f), 'Content-Length': a - de + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', ...(m && { 'Content-Range': `bytes ${de}-${a}/${s.size}` }) });
    if (q.method === 'HEAD' || !s.size) return r.end();
    fs.createReadStream(f, { start: de, end: a }).on('error', () => r.destroy()).pipe(r);
  });
}

/** La propia compu. Se revisa también el nombre pedido para que otra página no se haga pasar por ella. */
const esLocal = q => /^(::1|127\.|::ffff:127\.)/.test(q.socket.remoteAddress) && /^(localhost|127\.0\.0\.1):\d+$/.test(q.headers.host || '');
/** Una página abierta por dirección directa y no por una página ajena. */
const enCasa = q => /^(localhost|[\d.]+):\d+$/.test(q.headers.host || '') && [undefined, 'http://' + q.headers.host].includes(q.headers.origin);

const acceso = () => [path.join(datos, 'acceso-google.js'), path.join(web, 'acceso-google.js')].find(f => fs.existsSync(f));

/** Lo que solo se puede pedir desde esta compu. La cabecera propia evita que otra página abierta en el navegador lo pida. */
function pedido(q, r, url) {
  if (!esLocal(q)) return r.writeHead(403).end('Solo desde esta compu');
  if (q.method !== 'POST' || !q.headers['x-teleretro']) return r.writeHead(400).end('Pedido inválido');
  if (url.pathname === '/compartir') {
    compartir = url.searchParams.get('si') === '1';
    fs.writeFileSync(path.join(datos, 'ajustes.json'), JSON.stringify({ compartir }));
    return r.writeHead(204).end();
  }
  if (url.pathname === '/acceso') return cuerpo(q, 2000, texto => {
    const [id, secreto] = [/[\w-]+\.apps\.googleusercontent\.com/, /GOCSPX-[\w-]+/].map(x => (x.exec(texto) || [''])[0]);
    if (!id || !secreto) return r.writeHead(400).end();
    fs.writeFileSync(path.join(datos, 'acceso-google.js'), `const ACCESO_GOOGLE = ${JSON.stringify({ id, secreto })};\n`);
    r.writeHead(204).end();
  });
  const id = url.searchParams.get('id') || '';
  if (!/^[\w-]{11}$/.test(id)) return r.writeHead(400).end('Pedido inválido');
  const antes = cola.findIndex(d => d.id === id);
  if (antes >= 0 && cola[antes].estado === 'error') cola.splice(antes, 1);
  if (!cola.some(d => d.id === id)) cola.push({ id, titulo: (url.searchParams.get('titulo') || id).slice(0, 200), avance: 0, estado: 'espera' });
  siguiente();
  r.writeHead(202).end();
}

function atender(q, r) {
  const url = new URL(q.url, 'http://x'), ruta = url.pathname, local = esLocal(q);
  if (/^\/(descargar|compartir|acceso)$/.test(ruta)) return pedido(q, r, url);
  if (/^\/descargas(\/|$)/.test(ruta)) {
    if (!local && !(compartir && enCasa(q))) return r.writeHead(403).end('En tu compu, activa Compartir mis videos en Ajustes');
    if (ruta === '/descargas') return r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ files: bajados(), ...(local ? { cola, puede, compartir } : { cola: [] }) }));
    const f = path.resolve(destino, '.' + decodeURIComponent(ruta.slice('/descargas'.length)));
    return f.startsWith(destino + path.sep) ? mandar(q, r, f) : r.writeHead(403).end();
  }
  if (ruta.startsWith('/control/')) return enCasa(q) ? control(q, r, url) : r.writeHead(403).end();
  const nombre = ruta === '/control' ? 'control.html' : path.basename(ruta) || 'index.html'; // solo el nombre: nadie puede salir de la carpeta
  if (nombre === 'acceso-google.js') {
    const f = (local || compartir) && acceso();
    return f ? mandar(q, r, f) : r.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'no-store' }).end('');
  }
  mandar(q, r, nombre === 'TeleRetro.apk' ? path.join(__dirname, nombre) : path.join(web, nombre));
}

/** Lo usan este archivo, la app de escritorio y las pruebas. */
function iniciar(o = {}) {
  destino = path.resolve(o.destino || path.join(os.homedir(), 'Videos', 'TeleRetro'));
  datos = o.datos || __dirname;
  try { compartir = !!JSON.parse(fs.readFileSync(path.join(datos, 'ajustes.json'))).compartir; } catch (e) { compartir = false; }
  if (process.platform === 'darwin') process.env.PATH += ':/opt/homebrew/bin:/usr/local/bin'; // una app de Mac no ve lo instalado con Homebrew
  spawn('yt-dlp', ['--version']).on('error', () => {}).on('close', codigo => { puede = codigo === 0; });
  const servidor = http.createServer((q, r) => { try { atender(q, r); } catch (e) { r.writeHead(400).end('Pedido inválido'); } });
  return new Promise((listo, fallo) => servidor.once('error', fallo).listen(o.puerto === undefined ? 8123 : o.puerto, () => listo(servidor)));
}

module.exports = { iniciar };

if (require.main === module) iniciar({ destino: process.argv[2] }).then(async () => {
  const casa = await direccion();
  console.log(`En esta compu:     http://localhost:8123\nEn otras teles:    http://${casa}:8123\nPara Downloader:   http://${casa}:8123/TeleRetro.apk\nDescargas en:      ${destino}`);
}, e => { console.error(e.code === 'EADDRINUSE' ? 'TeleRetro ya está abierta en esta compu.' : e.message); process.exitCode = 1; });
