// Descargas con yt-dlp, una a la vez: las que pides y las que se guardan solas de los canales que más ves.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ALTURAS = { baja: 360, media: 720, alta: 1080 }, GIGAS = [5, 10, 25, 50];
const POR_TANDA = 10, CADA_TANDA = 12 * 3600e3, SEMANA = 7 * 24 * 3600e3, LIBRE = 5e9; // siempre deja 5 GB libres en el disco

const ajustes = { compartir: false, auto: false, calidad: 'alta', gigas: 10, tanda: 0 };
const cola = [];     // { id, titulo, avance, estado: 'espera' | 'baja' | 'error', detalle, auto }
let guardados = [];  // lo que se guardó solo: { id, ruta, bytes, cuando }. Sin ruta: ya se borró o es tuyo, no se vuelve a bajar solo
let destino, datos, puede = false, buscando = false;

const leer = (nombre, si) => { try { return JSON.parse(fs.readFileSync(path.join(datos, nombre))); } catch (e) { return si; } };
const anotar = (nombre, valor) => fs.writeFileSync(path.join(datos, nombre), JSON.stringify(valor));

function preparar(o) {
  ({ destino, datos } = o);
  const a = leer('ajustes.json', {});
  Object.assign(ajustes, { compartir: a.compartir === true, auto: a.auto === true, calidad: ALTURAS[a.calidad] ? a.calidad : 'alta', gigas: GIGAS.includes(a.gigas) ? a.gigas : 10, tanda: +a.tanda || 0 });
  guardados = leer('guardados.json', []);
  spawn('yt-dlp', ['--version']).on('error', () => {}).on('close', codigo => { puede = codigo === 0; });
}

/** Cambia un ajuste que llega de la página. Falso si no es válido. */
function ajustar(nombre, valor) {
  if (nombre === 'compartir' || nombre === 'auto') ajustes[nombre] = valor === '1';
  else if (nombre === 'calidad' && Object.keys(ALTURAS).includes(valor)) ajustes.calidad = valor;
  else if (nombre === 'gigas' && GIGAS.includes(+valor)) ajustes.gigas = +valor;
  else return false;
  if (nombre === 'auto') { ajustes.tanda = 0; if (!ajustes.auto) quitarEnEspera(); }
  anotar('ajustes.json', ajustes);
  return true;
}

function bajados(dir = destino, base = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => {
    if (f.name.startsWith('.')) return [];
    const ruta = base + f.name;
    return f.isDirectory() ? bajados(path.join(dir, f.name), ruta + '/') : /\.(mp4|m4v|webm|mkv|jpe?g|png)$/i.test(f.name) ? [ruta] : [];
  });
}

// ---- La cola ----

function pedir(id, titulo) {
  const solo = guardados.find(g => g.id === id && g.ruta && fs.existsSync(g.ruta));
  if (solo) { solo.ruta = null; return anotar('guardados.json', guardados); } // ya estaba: ahora es tuyo y no se renueva
  const antes = cola.findIndex(d => d.id === id && (d.estado === 'error' || (d.auto && d.estado === 'espera')));
  if (antes >= 0) cola.splice(antes, 1);
  const d = cola.find(x => x.id === id);
  if (d) d.auto = false; else cola.push({ id, titulo, avance: 0, estado: 'espera' });
  siguiente();
}

function quitarEnEspera() {
  for (let i = cola.length; i--;) if (cola[i].auto && cola[i].estado === 'espera') cola.splice(i, 1);
}

function siguiente() {
  if (cola.some(x => x.estado === 'baja')) return;
  const d = cola.find(x => x.estado === 'espera' && !x.auto) || cola.find(x => x.estado === 'espera');
  if (!d) return;
  if (d.auto && !hayLugar()) return quitarEnEspera();
  d.estado = 'baja';
  const nota = path.join(os.tmpdir(), `teleretro-${process.pid}.txt`), habia = new Set(bajados().map(f => path.join(destino, f)));
  fs.rmSync(nota, { force: true });
  const p = spawn('yt-dlp', [
    '--no-playlist', '--newline', '--js-runtimes', 'node', '--match-filter', '!is_live',
    '--progress-template', 'download:avance %(progress._percent_str)s',
    '-S', `vcodec:h264,res:${ALTURAS[ajustes.calidad]},acodec:aac`, '--merge-output-format', 'mp4', // lo que abre en cualquier Fire TV
    '--write-thumbnail', '--convert-thumbnails', 'jpg', '--windows-filenames',
    '--print-to-file', 'after_move:filepath', nota,
    '-P', destino, '-P', 'temp:' + path.join(destino, '.bajando'), '-o', '%(channel)s/%(title).100B.%(ext)s',
    '--', 'https://www.youtube.com/watch?v=' + d.id,
  ]);
  const oir = texto => {
    for (const linea of String(texto).split('\n')) {
      const m = /avance\s+([\d.]+)%/.exec(linea);
      if (m) d.avance = Math.floor(m[1]);
      if (linea.startsWith('ERROR')) d.detalle = linea.trim();
    }
  };
  p.stdout.on('data', oir);
  p.stderr.on('data', oir);
  const fin = bien => {
    if (d.auto && bien) apuntar(d.id, nota, habia);
    if (bien || d.auto) cola.splice(cola.indexOf(d), 1); else d.estado = 'error'; // lo automático no molesta con errores
    if (d.detalle) console.error(d.titulo, d.detalle);
    fs.rmSync(nota, { force: true });
    siguiente();
  };
  p.on('error', () => { d.detalle = 'Falta instalar yt-dlp.'; fin(false); });
  p.on('close', codigo => { if (d.estado === 'baja') fin(codigo === 0); });
}

// ---- Lo que se guarda solo ----

/** Solo se anota como automático un archivo que no existía: así nunca se borra algo tuyo. */
function apuntar(id, nota, habia) {
  let ruta = '';
  try { ruta = path.resolve(fs.readFileSync(nota, 'utf8').trim()); } catch (e) { /* yt-dlp no movió nada */ }
  const nuevo = ruta.startsWith(destino + path.sep) && !habia.has(ruta) && fs.existsSync(ruta);
  guardados.push(nuevo ? { id, ruta, bytes: fs.statSync(ruta).size, cuando: Date.now() } : { id, ruta: null });
  anotar('guardados.json', guardados);
}

const solos = () => guardados.filter(g => g.ruta && g.ruta.startsWith(destino + path.sep) && fs.existsSync(g.ruta));
const usado = () => solos().reduce((s, g) => s + g.bytes, 0);

function borrar(lista) {
  for (const g of lista) {
    try {
      fs.rmSync(g.ruta);
      fs.rmSync(g.ruta.replace(/\.\w+$/, '.jpg'), { force: true });
      g.ruta = null;
    } catch (e) { /* se está viendo: queda para la próxima */ }
  }
  anotar('guardados.json', guardados);
}

/** Si ya se llenó tu espacio, renueva lo automático que tenga más de una semana. Falso si aun así no cabe más. */
function hayLugar() {
  const viejos = solos().filter(g => Date.now() - g.cuando > SEMANA).sort((a, b) => a.cuando - b.cuando), tope = ajustes.gigas * 1e9;
  while (usado() >= tope && viejos.length) borrar([viejos.shift()]);
  fs.mkdirSync(destino, { recursive: true });
  const d = fs.statfsSync(destino);
  return usado() < tope && d.bavail * d.bsize > LIBRE;
}

/** Los videos con más vistas de un canal, sin Shorts ni directos (lista UULP de YouTube). No gasta búsquedas de Google. */
const populares = canal => new Promise(listo => {
  let texto = '';
  const p = spawn('yt-dlp', ['--flat-playlist', '-I', '1:40', '--print', '%(.{id,title,duration,availability})j', '--', 'https://www.youtube.com/playlist?list=UULP' + canal.slice(2)]);
  p.stdout.on('data', d => { texto += d; });
  p.on('error', () => listo([]));
  p.on('close', () => { try { listo(texto.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l))); } catch (e) { listo([]); } });
});

/** Primero el más visto de cada canal, luego los segundos, y así. De una hora o menos, y sin repetir. */
function elegir(listas, ya, cuantos) {
  const quedan = listas.map(l => l.filter(v => !ya.has(v.id) && v.duration <= 3600 && ['public', null, undefined].includes(v.availability))), r = [];
  for (let i = 0; r.length < cuantos && quedan.some(l => l[i]); i++) for (const l of quedan) if (l[i] && r.length < cuantos) r.push(l[i]);
  return r;
}

/** La página avisa cuáles canales ves más; cada medio día se agrega una tanda. */
async function guardarSolo(canales) {
  if (!ajustes.auto || !puede || buscando || !canales.length || Date.now() - ajustes.tanda < CADA_TANDA || cola.some(d => d.auto)) return;
  buscando = true;
  try {
    const listas = [];
    for (const c of canales) listas.push(await populares(c));
    if (!ajustes.auto || !listas.some(l => l.length)) return; // sin internet: se intenta la próxima vez
    const ya = new Set([...guardados, ...cola].map(x => x.id));
    for (const v of elegir(listas, ya, POR_TANDA)) cola.push({ id: v.id, titulo: v.title, avance: 0, estado: 'espera', auto: true });
    ajustes.tanda = Date.now();
    anotar('ajustes.json', ajustes);
  } finally { buscando = false; }
  siguiente();
}

const estado = () => ({ cola, puede, ajustes, solos: { cuantos: solos().length, bytes: usado() } });

module.exports = { preparar, ajustar, ajustes, bajados, pedir, guardarSolo, vaciar: () => borrar(solos()), estado, elegir, hayLugar };
