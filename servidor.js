// TeleRetro en tu casa: la página, las descargas, el control remoto y el APK.
// node servidor.js  [carpeta para las descargas, por ejemplo E:\TeleRetro]
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { control, cuerpo, direccion } = require('./control.js'), descargas = require('./descargas.js');
const web = path.join(__dirname, 'src/main/assets');
let destino, datos;       // carpetas: videos descargados y ajustes de esta compu
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };
const tipo = f => TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream';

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
  if (url.pathname === '/ajuste') return r.writeHead(descargas.ajustar(url.searchParams.get('nombre'), url.searchParams.get('valor')) ? 204 : 400).end();
  if (url.pathname === '/vaciar') { descargas.vaciar(); return r.writeHead(204).end(); }
  if (url.pathname === '/gustos') return cuerpo(q, 500, texto => {
    const canales = texto.split(',').filter(c => /^UC[\w-]{22}$/.test(c)).slice(0, 5);
    descargas.guardarSolo(canales).catch(e => console.error(e.message)).then(() => r.writeHead(204).end());
  });
  if (url.pathname === '/acceso') return cuerpo(q, 2000, texto => {
    const [id, secreto] = [/[\w-]+\.apps\.googleusercontent\.com/, /GOCSPX-[\w-]+/].map(x => (x.exec(texto) || [''])[0]);
    if (!id || !secreto) return r.writeHead(400).end();
    fs.writeFileSync(path.join(datos, 'acceso-google.js'), `const ACCESO_GOOGLE = ${JSON.stringify({ id, secreto })};\n`);
    r.writeHead(204).end();
  });
  const id = url.searchParams.get('id') || '';
  if (!/^[\w-]{11}$/.test(id)) return r.writeHead(400).end('Pedido inválido');
  descargas.pedir(id, (url.searchParams.get('titulo') || id).slice(0, 200));
  r.writeHead(202).end();
}

function atender(q, r) {
  const url = new URL(q.url, 'http://x'), ruta = url.pathname, local = esLocal(q);
  if (/^\/(descargar|ajuste|gustos|vaciar|acceso)$/.test(ruta)) return pedido(q, r, url);
  if (/^\/descargas(\/|$)/.test(ruta)) {
    if (!local && !(descargas.ajustes.compartir && enCasa(q))) return r.writeHead(403).end('En tu compu, activa Compartir mis videos en Ajustes');
    if (ruta === '/descargas') return r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ files: descargas.bajados(), ...(local ? descargas.estado() : { cola: [] }) }));
    const f = path.resolve(destino, '.' + decodeURIComponent(ruta.slice('/descargas'.length)));
    return f.startsWith(destino + path.sep) ? mandar(q, r, f) : r.writeHead(403).end();
  }
  if (ruta.startsWith('/control/')) return enCasa(q) ? control(q, r, url) : r.writeHead(403).end();
  const nombre = ruta === '/control' ? 'control.html' : path.basename(ruta) || 'index.html'; // solo el nombre: nadie puede salir de la carpeta
  if (nombre === 'acceso-google.js') {
    const f = (local || descargas.ajustes.compartir) && acceso();
    return f ? mandar(q, r, f) : r.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'no-store' }).end('');
  }
  mandar(q, r, nombre === 'TeleRetro.apk' ? path.join(__dirname, nombre) : path.join(web, nombre));
}

/** Lo usan este archivo, la app de escritorio y las pruebas. */
function iniciar(o = {}) {
  destino = path.resolve(o.destino || path.join(os.homedir(), 'Videos', 'TeleRetro'));
  datos = o.datos || __dirname;
  if (process.platform === 'darwin') process.env.PATH += ':/opt/homebrew/bin:/usr/local/bin'; // una app de Mac no ve lo instalado con Homebrew
  descargas.preparar({ destino, datos });
  const servidor = http.createServer((q, r) => { try { atender(q, r); } catch (e) { r.writeHead(400).end('Pedido inválido'); } });
  return new Promise((listo, fallo) => servidor.once('error', fallo).listen(o.puerto === undefined ? 8123 : o.puerto, () => listo(servidor)));
}

module.exports = { iniciar };

if (require.main === module) iniciar({ destino: process.argv[2] }).then(async () => {
  const casa = await direccion();
  console.log(`En esta compu:     http://localhost:8123\nEn otras teles:    http://${casa}:8123\nPara Downloader:   http://${casa}:8123/TeleRetro.apk\nDescargas en:      ${destino}`);
}, e => { console.error(e.code === 'EADDRINUSE' ? 'TeleRetro ya está abierta en esta compu.' : e.message); process.exitCode = 1; });
