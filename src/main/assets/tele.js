'use strict';
// Cámbialos a tu gusto (segundos).
const CADA_CUANTO = 12 * 60;
const DURACION_CORTE = 60;

const $ = id => document.getElementById(id);
const mem = {
  leer(k, si_no) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? si_no : v; } catch (e) { return si_no; } },
  guardar(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};

let files = [];
let canales = [], ch = null, idx = 0, pos = 0;
let suena = false, cargado = false, pausado = false, dormido = false, offline = false;
let visto = 0, espera = 0, fallos = 0, sonandoId = -1;
let corte = null, pendiente = null, reloj = 0, asoma = 0;
const ultimos = mem.leer('ultimos', {}); // video más nuevo de cada canal: { id: { v, t, at } }
let yt = null, ytApi = null, ytCarga = null, ytVivo = false, listaBuena = '', previa = '';
let encendida = Date.now();          // la programación solo corre mientras la tele está prendida
const duraciones = {}, listas = {};  // lo aprendido en esta sesión: segundos por video y videos por canal

// ---- Pantalla ----

const visible = id => !$(id).hidden;
let columnas = 5;

function medir() {
  const { clientWidth: w, clientHeight: h } = $('tele'), u = Math.min(w / 100, h / 56.25);
  const v = h <= w ? 1 : w < 600 ? 2.4 : 1.25; // en ventanas altas y celulares todo va más grande
  columnas = Math.floor((90 + 1.5 * v) / (18.3 * v));
  document.documentElement.style.setProperty('--u', u + 'px');
  document.documentElement.style.setProperty('--v', u * v + 'px');
  $('tele').classList.toggle('parado', h > w);
  encuadrar();
  if (visible('menu')) enfocar(foco, 'instant');
}
addEventListener('resize', medir);

/** Centra el video. En una ventana más alta que ancha, el menú lo sube para ponerse debajo. */
function encuadrar() {
  const { clientWidth: w, clientHeight: h } = $('tele');
  const ancho = 1920 / devicePixelRatio, alto = ancho * 9 / 16, k = Math.min(w / ancho, h / alto);
  const y = h > w && visible('menu') ? 0 : (h - alto * k) / 2;
  Object.assign($('yt').style, { width: ancho + 'px', height: alto + 'px', transform: `translate(${(w - ancho * k) / 2}px, ${y}px) scale(${k})` });
}

/** El telón tapa el video en los cambios de canal, los cortes y los avisos. */
function telon() {
  $('telon').hidden = !['cambio', 'corte', 'aviso', 'inicio'].some(visible);
  $('tele').classList.toggle('portada', visible('inicio'));
  $('tele').classList.toggle('enmenu', visible('menu'));
}

const reloj12 = d => d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
const hora = () => { $('hora').textContent = reloj12(new Date()); };

const rutaFoto = id => (Nativo.foto ? Nativo.foto(id) : 'foto/' + id);
const miniatura = video => `https://i.ytimg.com/vi/${video}/mqdefault.jpg`;
/** "Canal/Mi video.mp4" -> "Mi video" */
const nombreDe = ruta => ruta.split('/').pop().replace(/\.\w+$/, '');

/** Qué enseñar de un canal: el video en el que va o, si no lo has visto, el más nuevo que se conozca. */
function programaDe(c) {
  const p = mem.leer('punto:' + c.id, null);
  if (c.videos) return { imagen: miniatura(c.videos[c.i]), titulo: c.titulo };
  if (c.files) {
    const f = c.files.find(x => p && x.ruta === p.k) || c.files[0];
    return { imagen: f.portada === undefined ? '' : rutaFoto(f.portada), titulo: nombreDe(f.ruta) };
  }
  const v = p && p.k ? { v: p.k, t: p.n } : ultimos[c.id];
  return v && v.v ? { imagen: miniatura(v.v), titulo: v.t || '' } : { imagen: '', titulo: c.vivo ? 'En vivo' : '' };
}

function ponerLogo(el, c) {
  el.textContent = [...c.nombre][0].toUpperCase();
  if (!c.logo) return;
  const img = new Image();
  img.alt = '';
  img.referrerPolicy = 'no-referrer';
  img.onload = () => { el.textContent = ''; el.appendChild(img); };
  img.src = c.logo;
}

/** El logo en 4 puntos: estirado queda como un degradado con sus colores, sin que la tele tenga que desenfocar nada. */
const chiquita = src => src.replace(/=s\d+-/, '=s4-');

function pintarAmbiente(c) {
  const src = document.body.classList.contains('ligero') && c.logo ? chiquita(c.logo) : programaDe(c).imagen || c.logo;
  for (const img of document.querySelectorAll('.ambiente')) {
    img.referrerPolicy = 'no-referrer';
    if (src) img.src = src; else img.removeAttribute('src');
  }
}

// ---- Biblioteca (la manda la parte nativa cada vez que cambia la USB) ----

function biblioteca(l) {
  files = l.files;
  if (corte) corte.cola = []; // los números de archivo cambiaron
  // Se guardan para que los canales sigan ahí aunque desconectes la USB.
  if (l.csv && !Google.dentro()) mem.guardar('suscritos', leerCsv(l.csv));
  actualizar();
}

/** Manda lo que tú marcaste; si no has dicho nada, lo que declara el canal o su video más nuevo. */
function esIA(c) {
  const tuya = mem.leer('ia', {})[c.id];
  return tuya === undefined ? !!(c.ia || (ultimos[c.id] || {}).ia) : tuya;
}

function armar() {
  return armarCanales({
    files, catalogo: CATALOGO, suscritos: mem.leer('suscritos', []),
    favoritos: mem.leer('favoritos', []), aptos: mem.leer('aptos', []), ninos: mem.leer('modoNinos', false), esIA,
  });
}

/** Rehace la lista sin interrumpir lo que está sonando. */
function actualizar() {
  const ruta = ch && ch.files && ch.files[idx] && ch.files[idx].ruta, suelto = ch && ch.videos;
  canales = armar();
  if (suelto) return visible('menu') && pintarMenu(foco && foco.dataset.id);
  const mismo = ch && canales.find(c => c.id === ch.id);
  if (!mismo) sintonizar(Math.max(0, canales.findIndex(c => c.id === mem.leer('canal', ''))));
  else {
    if (ch.lista) mismo.lista = ch.lista;
    ch = mismo;
    if (ch.files) idx = Math.max(0, ch.files.findIndex(f => f.ruta === ruta));
  }
  if (visible('menu')) pintarMenu(foco && foco.dataset.id);
}

// ---- Canales ----

const sintonizar = i => poner(canales[(i + canales.length) % canales.length]);

/** Pone un canal o un video suelto: { videos: [ids], i, titulo, nombre }. */
function poner(c) {
  guardarPunto();
  callar();
  clearTimeout(reloj);
  if (corte) { visto = 0; quitarCorte(); }
  fallos = 0; pausado = false;
  $('aviso').hidden = $('inicio').hidden = true;
  ch = c || null;
  if (!c) return avisar('Sin canales', 'Conecta una USB con la carpeta TeleRetro.');
  if (!c.videos) mem.guardar('canal', c.id);
  presentar();
  reloj = setTimeout(arrancar, 1100);
}

function presentar() {
  $('tele').classList.remove('sale');
  pintarAmbiente(ch);
  ponerLogo($('cambioLogo'), ch);
  $('cambioLogo').hidden = !!ch.videos;
  $('cambioNumero').textContent = ch.videos ? ch.nombre : canales.indexOf(ch) + 1 + (ch.vivo ? ', en vivo' : esIA(ch) ? ', hecho con IA' : '');
  $('cambioNombre').textContent = ch.videos ? ch.titulo : ch.nombre;
  $('cambio').hidden = true;
  void $('cambio').offsetWidth; // reinicia la animación al cambiar rápido
  $('cambio').hidden = false;
  telon();
  Sonido.canal();
}

/** YouTube avisa que empezó antes de pintar la imagen: se espera a que el video avance para no enseñar negro. */
function asomarse(desde) {
  clearTimeout(asoma);
  if (!suena || ch.files || !visible('cambio')) return;
  const t = yt.getCurrentTime(), va = t - desde;
  if (va > .4 && va < 2) return descubrir();
  asoma = setTimeout(asomarse, 100, va < 0 || va >= 2 ? t : desde); // un salto en el tiempo no cuenta como avance
}

function descubrir() {
  if (!visible('cambio')) return;
  if (visible('menu')) { $('cambio').hidden = true; return telon(); }
  $('tele').classList.add('sale');
  setTimeout(() => {
    if (!$('tele').classList.contains('sale')) return;
    $('tele').classList.remove('sale');
    $('cambio').hidden = true;
    telon();
  }, 450);
}

/** En qué va el canal en este momento, contando el tiempo que no lo viste. */
function puntoVivo() {
  const p = mem.leer('punto:' + ch.id, null);
  return p && { k: p.k, t: p.t + Math.max(0, Date.now() - Math.max(p.at || 0, encendida)) / 1000 };
}

function guardarPunto() {
  if (!ch || !cargado || corte || ch.videos) return;
  const p = ch.files
    ? { k: ch.files[idx].ruta, t: pos }
    : ch.vivo ? { k: yt.getVideoData().video_id, t: 0, n: yt.getVideoData().title }
    : { k: (yt.getPlaylist() || [])[yt.getPlaylistIndex()], t: Math.floor(yt.getCurrentTime()), n: yt.getVideoData().title };
  if (p.k) mem.guardar('punto:' + ch.id, { ...p, at: Date.now() });
}

/** Segundos que has visto cada canal de YouTube. Sirve para guardar solos los que más ves; no sale de este aparato. */
function contarVisto() {
  if (ch.files || ch.videos || ch.vivo) return;
  const vistas = mem.leer('vistas', {});
  vistas[ch.id] = (vistas[ch.id] || 0) + 10;
  mem.guardar('vistas', vistas);
}

async function arrancar() {
  const este = ch, p = puntoVivo();
  espera = 0;
  if (ch.files) {
    const claves = ch.files.map(f => f.ruta), i = p ? claves.indexOf(p.k) : -1;
    const va = i < 0 ? { i: 0, t: 0 } : avanzar(claves, i, p.t, duraciones);
    idx = va.i;
    return tocar(va.t);
  }
  if (!await hayInternet()) { if (ch === este) sinInternet(); return; }
  if (ch !== este) return;
  try { await cargarYT(ch.vivo); } catch (e) { if (ch === este) sinInternet(); return; }
  if (ch !== este || dormido) return;
  if (ch.vivo) return; // empieza solo
  if (ch.videos) {
    previa = '';
    return yt.loadPlaylist(ch.videos, ch.i, 0);
  }
  previa = listaBuena === ch.lista ? '' : String(yt.getPlaylist() || '');
  const videos = listas[ch.lista] || [], i = p ? videos.indexOf(p.k) : -1;
  const va = i < 0 ? { i: 0, t: 0 } : avanzar(videos, i, p.t, duraciones);
  pendiente = i < 0 ? p : { k: videos[va.i], t: va.t };
  yt.loadPlaylist({ listType: 'playlist', list: ch.lista, index: va.i, startSeconds: Math.floor(va.t) });
}

function tocar(t) {
  pos = Math.floor(t);
  sonandoId = ch.files[idx].id;
  Nativo.tocar(sonandoId, pos);
}

function callar() {
  suena = cargado = false;
  sonandoId = -1;
  Nativo.callar();
  if (yt) yt.stopVideo();
  $('yt').className = 'fuera';
}

function paso(d) {
  if (!canales.length) return;
  const hayLocal = canales.some(c => c.files);
  let i = canales.indexOf(ch);
  if (i < 0) return sintonizar(Math.max(0, canales.findIndex(c => c.id === mem.leer('canal', '')))); // de un video suelto se regresa al canal
  do i = (i + d + canales.length) % canales.length; while (offline && hayLocal && !canales[i].files);
  sintonizar(i);
}

function programa(d) {
  if (!ch || ch.vivo) return;
  if (!ch.files) return d > 0 ? yt && yt.nextVideo() : yt && yt.previousVideo();
  idx = (idx + d + ch.files.length) % ch.files.length;
  tocar(0);
}

function empezo() {
  suena = cargado = true;
  pausado = false;
  espera = fallos = 0;
  $('aviso').hidden = true;
  if (ch.videos) { ch.i = Math.max(0, yt.getPlaylistIndex()); ch.titulo = yt.getVideoData().title || ch.titulo; ch.nombre = yt.getVideoData().author || ch.nombre; }
  pintarAmbiente(ch);
  telon();
  if (ch.files) descubrir(); else asomarse(yt.getCurrentTime());
  if (visible('menu')) pintarFicha();
}

/** Eventos del reproductor nativo: 'suena', 'fin', 'error' o 'largo' (pidió un segundo que ese video no tiene). */
function archivo(que, id, duracion) {
  if (id !== sonandoId || dormido) return;
  if (corte) return que === 'suena' ? undefined : siguienteComercial();
  if (duracion > 0) duraciones[ch.files[idx].ruta] = duracion;
  if (que === 'suena') return empezo();
  suena = false;
  if (que === 'largo') {
    const va = avanzar(ch.files.map(f => f.ruta), idx, pos, duraciones);
    idx = va.i;
    return tocar(va.t);
  }
  if (que === 'fin') return programa(1);
  if (++fallos >= ch.files.length) return avisar('Sin señal', 'No pude abrir los videos de esta carpeta. Conviértelos a MP4 (H.264).');
  programa(1);
}

// ---- YouTube ----

function cargarApi() {
  if (!ytApi) ytApi = new Promise((listo, fallo) => {
    window.onYouTubeIframeAPIReady = listo;
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; s.remove(); fallo(new Error('sin iframe_api')); };
    document.head.appendChild(s);
  });
  return ytApi;
}

/** Deja listo el reproductor. Con `vivo` abre lo que ese canal transmite en este momento: YouTube pide un reproductor aparte para eso. */
async function cargarYT(vivo) {
  await cargarApi();
  if (ytCarga && !vivo && !ytVivo) return ytCarga;
  if (ytCarga) ytCarga.reproductor.destroy();
  yt = null;
  ytVivo = !!vivo;
  let reproductor;
  ytCarga = new Promise(listo => {
    reproductor = new YT.Player('player', {
      ...(vivo && { videoId: 'live_stream' }),
      playerVars: { autoplay: vivo ? 1 : 0, ...(vivo && { channel: vivo }), controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, rel: 0, origin: location.origin },
      events: { onReady() { yt = reproductor; if (Nativo.web) yt.setVolume(mem.leer('volumen', 100)); listo(); }, onStateChange: e => { if (yt === reproductor) estadoYT(e.data); }, onError: () => { if (!yt || yt === reproductor) errorYT(); } },
    });
  });
  ytCarga.reproductor = reproductor;
  return ytCarga;
}

/** Si la lista no existe, YouTube no manda error: se queda callado o repite la del canal anterior. */
function listaFallida() {
  const l = String(yt.getPlaylist() || '');
  return !l || l === previa;
}

function otraLista() {
  if (ch.lista && ch.lista.startsWith('UULF')) { // sin videos largos: se usa todo lo que ha subido, con Shorts
    ch.lista = 'UU' + ch.lista.slice(4);
    return arrancar();
  }
  yt.stopVideo();
  avisar('Sin señal', 'Este canal no tiene videos disponibles.');
}

function estadoYT(estado) {
  if (!ch || ch.files || corte || dormido) return;
  suena = false;
  if (estado === YT.PlayerState.PAUSED && cargado) return pausado ? undefined : yt.playVideo(); // un canal al aire no se pausa
  if (estado !== YT.PlayerState.PLAYING) return;
  if (ch.vivo) { $('yt').className = ''; return empezo(); }
  if (listaFallida()) return otraLista();
  listaBuena = ch.lista;
  const videos = listas[ch.lista] = yt.getPlaylist(), n = yt.getPlaylistIndex();
  if (yt.getDuration() > 0) duraciones[videos[n]] = yt.getDuration();
  if (pendiente) { // ponerse al corriente con la programación
    const i = videos.indexOf(pendiente.k), va = i < 0 ? null : avanzar(videos, i, pendiente.t, duraciones);
    pendiente = va && { k: videos[va.i], t: va.t };
    if (va && va.i !== n) return yt.playVideoAt(va.i);
    pendiente = null;
    if (va && Math.abs(yt.getCurrentTime() - va.t) > 4) yt.seekTo(va.t, true);
  }
  yt.setLoop(true);
  $('yt').className = '';
  empezo();
}

function errorYT() {
  if (!ch || ch.files || dormido) return;
  pendiente = null;
  if (ch.vivo) return avisar('Sin señal', `${ch.nombre} no está transmitiendo en este momento.`);
  if (++fallos > 5) return avisar('Sin señal', 'Este canal no deja ver sus videos fuera de YouTube.');
  yt.nextVideo();
}

function hayInternet() {
  const freno = new AbortController();
  setTimeout(() => freno.abort(), 6000);
  return fetch('https://www.youtube.com/generate_204', { mode: 'no-cors', cache: 'no-store', signal: freno.signal })
    .then(() => !(offline = false), () => !(offline = true));
}

function sinInternet() {
  const local = canales.findIndex(c => c.files);
  guardarPunto();
  callar();
  if (local < 0) return avisar('Sin señal', 'No hay internet. Conecta una USB con la carpeta TeleRetro.');
  avisar('Sin señal', 'No hay internet. Pasando a tus videos…');
  clearTimeout(reloj);
  reloj = setTimeout(() => sintonizar(local), 3500);
}

// ---- Cortes comerciales ----

function empezarCorte() {
  guardarPunto();
  const turno = mem.leer('turno', 0), propios = comerciales(files);
  mem.guardar('turno', turno + 1);
  suena = false;
  corte = {
    queda: DURACION_CORTE, pos, video: false, foto: 0,
    cola: propios.map((_, i) => propios[(i + turno) % propios.length]),
    estilo: ['regresamos', 'fecha', 'negro'][turno % 3],
  };
  if (ch.files) Nativo.callar(); else { yt.pauseVideo(); $('yt').className = 'fuera'; }
  siguienteComercial();
}

function siguienteComercial() {
  const c = corte.queda > 0 && corte.cola.shift();
  corte.video = !!c && !esFoto(c.ruta);
  corte.foto = c && !corte.video ? 10 : 0;
  sonandoId = corte.video ? c.id : -1;
  $('foto').hidden = !corte.foto;
  $('corte').hidden = !!c;
  if (visible('menu')) pintarFicha();
  Sonido.ambiente(!c && corte.queda > 0 && corte.estilo !== 'negro');
  if (corte.foto) $('foto').src = rutaFoto(c.id);
  if (corte.video) Nativo.tocar(c.id, 0);
  else if (corte.queda <= 0) return terminarCorte();
  else pintarCorte();
  telon();
}

function pintarCorte() {
  const ahora = new Date(), queda = Math.max(0, corte.queda), cuenta = Math.floor(queda / 60) + ':' + String(queda % 60).padStart(2, '0');
  const fecha = corte.estilo === 'fecha';
  $('corte').className = corte.estilo;
  $('corteGrande').textContent = fecha ? reloj12(ahora) : cuenta;
  $('corteTexto').textContent = fecha ? `${ahora.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}. Volvemos en ${cuenta}` : `${ch.nombre} vuelve en un momento`;
  $('corteLinea').style.setProperty('--queda', queda / DURACION_CORTE * 100 + '%');
  if (visible('menu')) pintarFicha();
}

function quitarCorte() {
  corte = null;
  $('corte').hidden = $('foto').hidden = true;
  Sonido.ambiente(false);
  telon();
}

function terminarCorte() {
  const t = corte.pos;
  quitarCorte();
  Sonido.regreso();
  visto = 0;
  if (ch.files) return tocar(t);
  $('yt').className = '';
  yt.playVideo();
}

setInterval(() => {
  if (dormido || !ch) return;
  if (corte) {
    corte.queda--;
    if (corte.video) return; // el comercial termina completo
    if (corte.queda <= 0) return terminarCorte();
    if (corte.foto && --corte.foto === 0) return siguienteComercial();
    return pintarCorte();
  }
  if (pausado) return;
  if (suena) {
    if (++visto % 10 === 0) { guardarPunto(); contarVisto(); }
    if (visto >= CADA_CUANTO && !ch.vivo && !['menu', 'opciones', 'clave', 'panel', 'recorrido'].some(visible)) empezarCorte(); // lo que va en vivo se perdería
  } else if (!ch.files && ++espera === 8 && !ch.vivo && yt && $('aviso').hidden && listaFallida()) {
    otraLista();
  } else if (!ch.files && espera % 20 === 0) {
    const este = ch, estabaOffline = offline;
    hayInternet().then(si => {
      if (ch !== este || suena || corte) return;
      if (!si) return estabaOffline ? undefined : sinInternet();
      if (estabaOffline) return yt ? arrancar() : location.reload();
      if (espera >= 60) avisar('Sin señal', 'Este canal no responde. Cambia con las flechas de arriba y abajo.');
    });
  } else if (ch.files && offline && ++espera % 30 === 0) hayInternet();
}, 1000);

function avisar(titulo, texto) {
  suena = false;
  $('cambio').hidden = true;
  $('avisoTitulo').textContent = titulo;
  $('avisoTexto').textContent = texto;
  $('aviso').hidden = false;
  telon();
}

// ---- Control remoto ----

const enNinos = () => mem.leer('modoNinos', false);

function tecla(t, repetida) {
  if (visible('inicio')) return;
  // Al dejar presionada una flecha solo se repite lo que sirve: cambiar de canal y recorrer el menú.
  if (repetida && (!FLECHAS[t] || visible('clave') || visible('recorrido') || (!visible('menu') && (t === 'izq' || t === 'der')))) return;
  if (visible('recorrido')) return teclaRecorrido(t);
  if (visible('panel')) return teclaPanel(t);
  if (visible('clave')) return teclaClave(t);
  if (visible('opciones')) return teclaOpciones(t);
  if (visible('menu')) return teclaMenu(t);
  if (t === 'menu') return enNinos() ? pedirClave() : abrirMenu();
  if (t === 'atras') return enNinos() ? pedirClave() : Nativo.salir();
  if (t === 'arriba' || t === 'canalmas') return paso(1);
  if (t === 'abajo' || t === 'canalmenos') return paso(-1);
  if (t === 'ok') return abrirMenu();
  if (corte || !cargado || ch.vivo) return;
  if (t === 'der') return programa(1);
  if (t === 'izq') return programa(-1);
  if (t === 'pausa') return pausar();
  if (t === 'regresar' || t === 'adelantar') {
    const d = t === 'adelantar' ? 30 : -30;
    if (ch.files) Nativo.saltar(pos = Math.max(0, pos + d)); else yt.seekTo(yt.getCurrentTime() + d, true);
  }
}

/** Se pausa lo que tú elegiste; los canales de YouTube van al aire. */
const sePausa = () => !!ch && !!(ch.files || ch.videos) && cargado && !corte;
function pausar() {
  if (!sePausa()) return;
  pausado = !pausado;
  suena = !pausado;
  if (ch.files) Nativo.pausar(pausado);
  else if (pausado) yt.pauseVideo();
  else yt.playVideo();
}

// ---- Encender, dormir y despertar ----

function encender() {
  $('encender').hidden = true;
  $('inicio').classList.add('prende');
  Sonido.arranque();
  setTimeout(() => {
    encendida = Date.now();
    Nativo.listo();
    if (!mem.leer('recorrido', false) && !enNinos()) abrirRecorrido();
    if (Google.dentro()) traerSuscripciones().catch(() => {}); // sin internet se queda la última lista
  }, 2600);
}

function dormir() {
  guardarPunto();
  clearTimeout(reloj);
  if (corte) quitarCorte();
  callar();
  dormido = true;
}

function despertar() {
  dormido = false;
  encendida = Date.now();
  if (ch) poner(ch);
}
