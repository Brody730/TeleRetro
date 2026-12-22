'use strict';
// El menú: pestañas arriba, lo que está sonando y filas que se recorren con el control.
// Cada .fila es un renglón: izquierda y derecha se mueven dentro; arriba y abajo cambian de renglón.

let pestana = 'inicio', foco = null, clave = null, portadasFallan = false, apps = [];
const busqueda = { texto: '', videos: [], nota: '' };

const pestanas = () => (enNinos() ? [['inicio', 'Tus canales']]
  : [['inicio', 'Inicio'], ['tele', 'Tele y cine'], ['canales', 'Mis canales'], ['ninos', 'Niños'], ['videos', 'Mis videos'], ['buscar', 'Buscar'], ['ajustes', 'Ajustes']]);
const favoritos = () => mem.leer('favoritos', []);
const aptos = () => mem.leer('aptos', []);

function nodo(tipo, clase, texto) {
  const e = document.createElement(tipo);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function icono(nombre, clase) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-' + nombre);
  if (clase) s.setAttribute('class', clase);
  s.appendChild(u);
  return s;
}

function boton(clase, id, texto, alPresionar, dibujo) {
  const b = nodo('button', clase);
  if (dibujo) b.appendChild(dibujo);
  if (texto) b.append(texto);
  b.dataset.id = id;
  b.onclick = () => { enfocar(b, 'no'); alPresionar(b); };
  return b;
}
const pastilla = (id, texto, f, dibujo) => boton('pastilla vidrio', id, texto, f, dibujo);

// ---- Abrir, cerrar y pintar ----

function abrirMenu() {
  $('menu').hidden = false;
  if (!pestanas().some(([id]) => id === pestana)) pestana = 'inicio';
  hora();
  pintarMenu(ch && ch.id);
  telon();
  encuadrar();
  Sonido.elegir();
}

function cerrarMenu() {
  $('menu').hidden = true;
  foco = null;
  encuadrar();
  telon();
}

function pintarMenu(enfocado) {
  const contenido = $('contenido');
  $('pestanas').querySelectorAll('button').forEach(b => b.remove());
  for (const [id, texto] of pestanas()) {
    const b = boton(id === pestana ? 'activa' : '', 'p:' + id, texto, () => verPestana(id));
    $('pestanas').appendChild(b);
  }
  contenido.textContent = '';
  if (enNinos()) VISTAS.solo(); else VISTAS[pestana]();
  pintarFicha();
  const todos = [...$('menu').querySelectorAll(ENFOCABLE)];
  enfocar(todos.find(b => b.dataset.id === enfocado) || contenido.querySelector('.tarjeta') || $('pestanas').querySelector('.activa'), 'instant');
}

function verPestana(id) {
  pestana = id;
  pintarMenu('p:' + id);
  Sonido.mover();
}

/** Lo que está sonando, con sus botones. */
function pintarFicha() {
  const aire = alAire(), video = ch && !ch.files && cargado && !corte ? yt.getVideoData() : null;
  $('fichaNombre').textContent = aire.nombre;
  $('fichaTitulo').textContent = aire.titulo;
  const lista = [];
  if (ch && !enNinos()) {
    if (!ch.videos) {
      const es = favoritos().includes(ch.id);
      lista.push(['a:fav', es ? 'En favoritos' : 'Favorito', () => marcar('favoritos', ch), icono('corazon', es ? 'lleno' : '')]);
    }
    if (sePausa()) lista.push(['a:pausa', pausado ? 'Seguir' : 'Pausar', () => { pausar(); pintarFicha(); }, icono(pausado ? 'seguir' : 'pausa')]);
    if (Nativo.descargar && !ch.vivo && video && video.video_id) lista.push(['a:baja', textoDescarga(video.video_id), () => descargar(video.video_id, video.title), icono('bajar')]);
  }
  const antes = foco && foco.dataset.id, firma = lista.map(l => l[1]).join();
  if ($('acciones').dataset.firma === firma && $('acciones').children.length) return;
  $('acciones').dataset.firma = firma;
  $('acciones').textContent = '';
  for (const l of lista) $('acciones').appendChild(pastilla(...l));
  if (foco && !foco.isConnected) enfocar([...$('acciones').children].find(b => b.dataset.id === antes) || $('pestanas').querySelector('.activa'), 'no');
}

// ---- Foco ----

const ENFOCABLE = 'button:not([hidden]), input';

/** como: 'smooth', 'instant' o 'no' (con el mouse no se mueve nada). */
function enfocar(b, como) {
  if (foco) foco.classList.remove('foco');
  foco = b || null;
  if (!b) return;
  b.classList.add('foco');
  if (document.activeElement !== b) b.focus({ preventScroll: true });
  const activa = $('pestanas').querySelector('.activa'), luz = $('luz'), fila = b.closest('.fila'), contenido = $('contenido');
  if (activa) Object.assign(luz.style, { width: activa.offsetWidth + 'px', transform: `translateX(${activa.offsetLeft}px)` });
  luz.className = b === activa ? 'fuerte' : '';
  if (como === 'no') return;
  if (document.body.classList.contains('ligero')) como = 'instant'; // una tele no alcanza a dibujar el deslizamiento: se ve trabado y tarda más
  fila.scrollTo({ left: b.offsetLeft - (fila.clientWidth - b.offsetWidth) / 2, behavior: como });
  contenido.scrollTo({ top: contenido.contains(b) ? (b.closest('.estante') || fila).offsetTop : 0, behavior: como });
}

function moverFoco(t) {
  const botones = f => [...f.querySelectorAll(ENFOCABLE)];
  const filas = [$('pestanas'), ...$('menu').querySelectorAll('.fila:not(#pestanas)')].filter(f => botones(f).length);
  const fila = foco.closest('.fila'), d = t === 'arriba' || t === 'izq' ? -1 : 1;
  if (t === 'izq' || t === 'der') {
    const b = botones(fila)[botones(fila).indexOf(foco) + d];
    if (!b) return;
    if (fila.id === 'pestanas') return verPestana(b.dataset.id.slice(2));
    enfocar(b, 'smooth');
    return Sonido.mover();
  }
  const otra = filas[filas.indexOf(fila) + d];
  if (!otra) return;
  const medio = b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; };
  const x = $('contenido').contains(fila) ? medio(foco) : 0; // al entrar a las filas se empieza por la izquierda
  enfocar(otra.querySelector('.activa') || botones(otra).reduce((a, b) => (Math.abs(medio(b) - x) < Math.abs(medio(a) - x) ? b : a)), 'smooth');
  Sonido.mover();
}

function teclaMenu(t) {
  if (FLECHAS[t]) return foco && moverFoco(t);
  if (t === 'ok') return foco && (foco.tagName === 'INPUT' ? buscarVideos() : foco.click());
  if (t === 'atras') { Sonido.cerrar(); return cerrarMenu(); }
  if (t === 'pausa') { pausar(); return pintarFicha(); }
  if (t === 'menu' && foco && foco.opciones) foco.opciones();
}

// ---- Tarjetas ----

function vestir(cuadro, imagen, c) {
  cuadro.querySelectorAll('img, .logo').forEach(e => e.remove());
  cuadro.firstChild && cuadro.firstChild.nodeType === 3 && cuadro.firstChild.remove();
  const foto = (src, clase) => {
    const i = new Image();
    i.alt = ''; i.loading = 'lazy'; i.referrerPolicy = 'no-referrer'; i.className = clase || ''; i.src = src;
    return i;
  };
  const logo = clase => { const l = nodo('span', 'logo ' + clase); l.appendChild(foto(c.logo)); return l; };
  if (imagen) {
    const i = foto(imagen), sinFoto = () => vestir(cuadro, '', c);
    i.onerror = sinFoto;
    i.onload = () => { if (i.naturalWidth === 120) sinFoto(); }; // YouTube manda un cuadro gris de 120 px si no hay miniatura
    cuadro.prepend(i);
    if (c.logo) i.after(logo('chico'));
  } else if (c.logo) cuadro.prepend(foto(chiquita(c.logo), 'suave'), logo(''));
  else cuadro.prepend([...(c.nombre || '?')][0].toUpperCase());
}

function tarjeta(id, titulo, detalle, imagen, c, alPresionar, opciones) {
  const b = boton('tarjeta', id, '', alPresionar), cuadro = nodo('span', 'cuadro');
  vestir(cuadro, imagen, c);
  if (!c.id) b.classList.add('doble'); // de un video importa el título completo
  b.append(cuadro, nodo('span', 'titulo', titulo), nodo('span', 'detalle', detalle || '\u00a0'));
  if (opciones && !enNinos()) {
    b.opciones = opciones;
    b.oncontextmenu = e => { e.preventDefault(); enfocar(b, 'no'); opciones(); };
  }
  return b;
}

/** Marcas de la esquina: vivo, IA, niños y favorito. */
function sellar(b, c) {
  const viejos = b.querySelector('.sellos'), sellos = nodo('span', 'sellos');
  if (c.vivo) sellos.appendChild(nodo('i', 'vivo', 'VIVO'));
  if (esIA(c)) sellos.appendChild(nodo('i', '', 'IA'));
  if (!enNinos() && aptos().includes(c.id)) sellos.appendChild(icono('nino'));
  if (!enNinos() && favoritos().includes(c.id)) sellos.appendChild(icono('corazon', 'lleno'));
  if (viejos) viejos.remove();
  b.firstChild.appendChild(sellos);
}

function tarjetaCanal(c) {
  const p = programaDe(c), b = tarjeta(c.id, c.nombre, p.titulo, p.imagen, c, () => {
    cerrarMenu();
    if (c === ch) Sonido.cerrar(); else sintonizar(canales.indexOf(c));
  }, () => opcionesCanal(c));
  sellar(b, c);
  if (c.lista) { b.canal = c; mirar.observe(b); }
  return b;
}

/** Un video de la USB o descargado: se ve desde el principio, o sigue si ya ibas en él. */
const tarjetaArchivo = (c, f) => tarjeta('f:' + f.ruta, nombreDe(f.ruta), c.nombre, f.portada === undefined ? '' : rutaFoto(f.portada), { nombre: nombreDe(f.ruta) }, () => {
  cerrarMenu();
  if (ch === c) guardarPunto();
  const p = mem.leer('punto:' + c.id, null);
  if (!p || p.k !== f.ruta) { mem.guardar('punto:' + c.id, { k: f.ruta, t: 0, at: Date.now() }); cargado = false; }
  sintonizar(canales.indexOf(c));
});

const tarjetaVideo = (v, i) => tarjeta('v:' + v.id, v.titulo, hechoConIA(v.titulo) ? v.canal + ', hecho con IA' : v.canal, miniatura(v.id), { nombre: v.titulo }, () => {
  cerrarMenu();
  poner({ id: 'suelto', videos: busqueda.videos.map(x => x.id), i, titulo: v.titulo, nombre: v.canal });
}, Nativo.descargar && (() => abrirOpciones(v.titulo, [[textoDescarga(v.id), () => descargar(v.id, v.titulo), 'bajar']])));

function tarjetaDescarga(d) {
  const falla = d.estado === 'error';
  const b = tarjeta('d:' + d.id, d.titulo, falla ? 'Falló. Reintentar' : d.estado === 'baja' ? `Descargando ${d.avance}%` : 'En espera', miniatura(d.id), { nombre: d.titulo }, () => falla && descargar(d.id, d.titulo));
  const barra = nodo('i', 'avance');
  barra.style.setProperty('--queda', d.avance + '%');
  b.firstChild.appendChild(barra);
  return b;
}

/** Al detenerte en un canal que no has visto, pregunta cuál es su video más nuevo para ponerle portada. */
const mirar = new IntersectionObserver(vistas => {
  for (const { target: b, isIntersecting } of vistas) {
    clearTimeout(b.espera);
    if (isIntersecting) b.espera = setTimeout(() => traerPortada(b), 300);
  }
});

async function traerPortada(b) {
  const c = b.canal, u = ultimos[c.id];
  if (!Google.dentro() || portadasFallan || mem.leer('punto:' + c.id, null) || (u && Date.now() - u.at < 12 * 3600e3)) return mirar.unobserve(b);
  mirar.unobserve(b);
  try {
    ultimos[c.id] = { ...await Google.ultimo(c.id), at: Date.now() };
    mem.guardar('ultimos', ultimos);
  } catch (e) { portadasFallan = true; return; } // sin internet o sin cuota: se quedan los logos
  const p = programaDe(c);
  if (p.imagen) vestir(b.firstChild, p.imagen, c);
  sellar(b, c);
  b.querySelector('.detalle').textContent = p.titulo || '\u00a0';
}

// ---- Contenido de cada pestaña ----

function estante(titulo, tarjetas, cuantos) {
  if (!tarjetas.length) return;
  const e = nodo('div', 'estante'), fila = nodo('div', 'fila');
  if (titulo) {
    const h = nodo('h2', '', titulo);
    if (cuantos) h.appendChild(nodo('span', '', cuantos));
    e.appendChild(h);
  }
  fila.append(...tarjetas);
  e.appendChild(fila);
  if (Nativo.web && tarjetas.length > columnas) {
    for (const [lado, d] of [['izq', -1], ['der', 1]]) {
      const f = nodo('span', 'corre vidrio ' + lado);
      f.appendChild(icono(lado));
      f.onclick = () => fila.scrollBy({ left: d * fila.clientWidth * .8, behavior: 'smooth' });
      e.appendChild(f);
    }
    e.classList.add('principio');
    fila.onscroll = () => e.classList.toggle('principio', fila.scrollLeft < 5);
  }
  $('contenido').appendChild(e);
  return e;
}

function renglon(clase, ...botones) {
  const f = nodo('div', 'fila ' + clase);
  f.append(...botones);
  $('contenido').appendChild(f);
}
const vacio = texto => $('contenido').appendChild(nodo('p', 'vacio', texto));
const ajuste = (id, texto, detalle, f) => { const b = boton('ajuste', id, texto, f); b.appendChild(nodo('span', '', detalle)); return b; };

const VISTAS = {
  inicio() {
    const vistos = canales.map(c => [c, mem.leer('punto:' + c.id, null)]).filter(([, p]) => p).sort((a, b) => b[1].at - a[1].at).slice(0, 12);
    estante('Favoritos', canales.filter(c => favoritos().includes(c.id)).map(tarjetaCanal));
    estante('Vistos hace poco', vistos.map(([c]) => tarjetaCanal(c)));
    estante('Mis videos', canales.filter(c => c.files).map(tarjetaCanal));
    estante('Para descubrir', canales.filter(c => c.seccion === 'Para descubrir' && !esIA(c)).map(tarjetaCanal));
  },

  tele() {
    for (const [titulo, seccion] of [['Tele de México en vivo', 'Tele en vivo'], ['Películas gratis', 'Películas']]) estante(titulo, canales.filter(c => c.seccion === seccion).map(tarjetaCanal));
    estante('Tus apps', apps.map((nombre, i) => tarjeta('app:' + i, nombre, 'Abrir', 'app/' + i, { nombre }, () => Nativo.abrirApp(i))));
  },

  canales() {
    const mios = canales.filter(c => c.seccion === 'Mis canales');
    if (!mios.length) {
      vacio('Aquí aparecen los canales de YouTube a los que estás suscrito, ordenados por tema.');
      renglon('', pastilla('google', 'Entrar con Google', botonGoogle));
    }
    for (const [nombre, cs] of porTema(mios.filter(c => !esIA(c)))) estante(nombre, cs.map(tarjetaCanal), cs.length);
    const ia = canales.filter(esIA);
    estante('Hechos con IA', ia.map(tarjetaCanal), ia.length);
  },

  ninos() {
    renglon('', pastilla('ninos', 'Activar modo niños', pedirClave, icono('nino')));
    estante('Lo que pueden ver', canales.filter(c => aptos().includes(c.id)).map(tarjetaCanal));
    estante('Canales para niños', canales.filter(c => c.seccion === 'Para niños' && !esIA(c)).map(tarjetaCanal));
    vacio(`Marca un canal como apto para niños ${Nativo.web ? 'con clic derecho, o dejándolo presionado' : 'con el botón ☰'}. En el modo niños solo se ven esos.`);
  },

  videos() {
    const locales = canales.filter(c => c.files);
    estante('Descargas en curso', (Nativo.cola || []).map(tarjetaDescarga));
    for (const c of locales) estante(c.nombre, c.files.map(f => tarjetaArchivo(c, f)), c.files.length);
    if (!locales.length) vacio(Nativo.web ? 'Aquí aparecen tus películas y lo que descargues. Se ven sin internet.' : 'Conecta una USB con la carpeta TeleRetro. Se ve sin internet.');
    if (Nativo.abrirUsb) renglon('', pastilla('usb', 'Abrir USB o carpeta', Nativo.abrirUsb));
  },

  buscar() {
    if (Nativo.web) {
      const campo = nodo('input', 'vidrio');
      Object.assign(campo, { id: 'campo', type: 'text', spellcheck: false, placeholder: 'Videos y canales', value: busqueda.texto, autocomplete: 'off', enterKeyHint: 'search' });
      campo.dataset.id = 'campo';
      campo.oninput = () => escribir(campo.value);
      campo.onfocus = () => { if (foco !== campo) enfocar(campo, 'no'); };
      renglon('', campo, pastilla('buscar', 'Buscar', buscarVideos));
    } else {
      const campo = nodo('span', 'vidrio');
      campo.id = 'campo';
      renglon('', campo, pastilla('espacio', 'Espacio', () => escribir(busqueda.texto + ' ')), pastilla('borrar', 'Borrar', () => escribir(busqueda.texto.slice(0, -1))), pastilla('buscar', 'Buscar', buscarVideos));
      for (const letras of ['abcdefghijklmn', 'ñopqrstuvwxyz', '0123456789']) renglon('letras', ...[...letras].map(l => boton('letra', 'l:' + l, l, () => escribir(busqueda.texto + l))));
      escribir(busqueda.texto);
    }
    const r = nodo('div');
    r.id = 'resultados';
    $('contenido').appendChild(r);
    pintarResultados();
  },

  ajustes() {
    const n = canales.filter(c => c.seccion === 'Mis canales').length;
    renglon('suelta', Google.dentro() ? ajuste('google', 'Salir de Google', n + ' suscripciones', botonGoogle) : ajuste('google', 'Entrar con Google', 'Trae tus suscripciones', botonGoogle));
    renglon('suelta', ajuste('ninos', 'Modo niños', 'Solo los canales que marcaste', pedirClave));
    renglon('suelta', ajuste('recorrido', 'Cómo usar el control', 'Repasar los botones', abrirRecorrido));
    if (control) renglon('suelta', ajuste('control', 'Usar mi celular como control', control.codigo, abrirControl));
    for (const a of Nativo.ajustes || []) renglon('suelta', ajuste(...a));
  },

  solo() {
    estante('', canales.map(tarjetaCanal));
    renglon('', pastilla('ninos', 'Salir del modo niños', pedirClave));
  },
};

// ---- Buscar ----

function escribir(texto) {
  busqueda.texto = texto.slice(0, 80);
  if (!Nativo.web) $('campo').textContent = busqueda.texto || 'Videos y canales';
  if ($('resultados')) pintarResultados();
}

function pintarResultados() {
  const contenido = $('contenido'), r = $('resultados'), buscado = sinAcentos(busqueda.texto.trim());
  r.textContent = '';
  const antes = contenido.children.length;
  if (buscado.length > 1) estante('Canales', canales.filter(c => sinAcentos(c.nombre).includes(buscado)).slice(0, 20).map(tarjetaCanal));
  const videos = busqueda.videos.map(tarjetaVideo);
  for (let i = 0; i < videos.length; i += columnas) estante(i ? '' : 'Videos', videos.slice(i, i + columnas));
  if (busqueda.nota) vacio(busqueda.nota);
  r.append(...[...contenido.children].slice(antes));
}

async function buscarVideos(desde) {
  const texto = busqueda.texto.trim();
  if (!texto) return;
  const nota = (n, videos) => { Object.assign(busqueda, { nota: n, videos: videos || [] }); if ($('resultados')) pintarResultados(); };
  if (!Google.dentro()) return nota('Para buscar videos, primero entra con Google en Ajustes.');
  nota('Buscando…');
  try {
    const videos = await Google.buscar(texto);
    if (busqueda.texto.trim() !== texto) return;
    nota(videos.length ? '' : 'No encontré videos con ese nombre.', videos);
    const primero = [...$('contenido').querySelectorAll('.tarjeta')].find(b => b.dataset.id.startsWith('v:'));
    if ((!Nativo.web || desde === 'control') && primero && foco && foco.dataset.id === 'buscar') enfocar(primero, 'smooth'); // con el control, el teclado queda en medio
  } catch (e) { nota(e.message); }
}

// ---- Descargas (las hace servidor.js; web.js pone Nativo.descargar cuando está disponible) ----

function textoDescarga(id) {
  const d = (Nativo.cola || []).find(x => x.id === id);
  return !d ? 'Descargar' : d.estado === 'error' ? 'Reintentar descarga' : d.estado === 'baja' ? `Descargando ${d.avance}%` : 'En espera';
}

function descargar(id, titulo) {
  const d = (Nativo.cola || []).find(x => x.id === id);
  if (!d || d.estado === 'error') Nativo.descargar(id, titulo);
  Sonido.elegir();
}

// ---- Opciones de un canal ----

function marcar(lista, c) {
  const antes = mem.leer(lista, []);
  mem.guardar(lista, antes.includes(c.id) ? antes.filter(id => id !== c.id) : [...antes, c.id]);
  Sonido.elegir();
  actualizar();
}

function opcionesCanal(c) {
  if (!c || c.videos) return;
  abrirOpciones(c.nombre, [
    [favoritos().includes(c.id) ? 'Quitar de favoritos' : 'Agregar a favoritos', () => marcar('favoritos', c), 'corazon'],
    [aptos().includes(c.id) ? 'Quitar de niños' : 'Apto para niños', () => marcar('aptos', c), 'nino'],
    ...(c.files ? [] : [[esIA(c) ? 'No está hecho con IA' : 'Está hecho con IA', () => marcarIA(c), 'ia']]),
  ]);
}

function marcarIA(c) {
  mem.guardar('ia', { ...mem.leer('ia', {}), [c.id]: !esIA(c) });
  Sonido.elegir();
  actualizar();
}

/** Las apps instaladas en la tele; las manda la parte nativa. */
function ponerApps(nombres) {
  apps = nombres;
  if (visible('menu') && pestana === 'tele') pintarMenu(foco && foco.dataset.id);
}

function abrirOpciones(titulo, opciones) {
  $('opcionesTitulo').textContent = titulo;
  $('opcionesLista').textContent = '';
  for (const [texto, f, dibujo] of opciones) {
    const b = nodo('button', 'pastilla');
    b.append(icono(dibujo), texto);
    b.onclick = () => { $('opciones').hidden = true; f(); };
    $('opcionesLista').appendChild(b);
  }
  $('opcionesLista').firstChild.classList.add('foco');
  $('opciones').hidden = false;
  Sonido.elegir();
}

function teclaOpciones(t) {
  const activo = $('opcionesLista').querySelector('.foco');
  if (t === 'atras' || t === 'menu') { Sonido.cerrar(); $('opciones').hidden = true; return; }
  if (t === 'ok') return activo.click();
  const otro = t === 'arriba' ? activo.previousSibling : t === 'abajo' ? activo.nextSibling : null;
  if (otro) { activo.classList.remove('foco'); otro.classList.add('foco'); Sonido.mover(); }
}

// ---- Mensajes y cuenta de Google ----

function abrirPanel(titulo, texto, codigo) {
  $('panelTitulo').textContent = titulo;
  $('panelTexto').textContent = texto;
  $('panelCodigo').textContent = codigo || '';
  $('panelCodigo').hidden = !codigo;
  $('panelQr').hidden = true;
  $('panel').hidden = false;
}

function teclaPanel(t) {
  if (t !== 'atras' && (t !== 'ok' || visible('panelCodigo'))) return;
  Google.cancelar();
  $('panel').hidden = true;
  Sonido.cerrar();
}

async function botonGoogle() {
  if (Google.dentro()) {
    Google.salir();
    mem.guardar('suscritos', []);
    return actualizar();
  }
  if (!Google.listo()) return abrirPanel('Falta conectar con Google', 'TeleRetro necesita su propio acceso de Google Cloud. Los pasos están en la guía (README.md). Mientras, puedes cargar tus suscripciones con el archivo CSV.');
  abrirPanel('Entrar con Google', 'Pidiendo un código…');
  try {
    if (!await Google.entrar((url, codigo) => abrirPanel('Entrar con Google', `En tu celular abre ${url.replace(/^https?:\/\/(www\.)?/, '')} y escribe este código:`, codigo))) return;
    abrirPanel('Listo', 'Trayendo tus suscripciones…');
    await traerSuscripciones();
    portadasFallan = false;
    abrirPanel('Listo', `Ya están tus ${mem.leer('suscritos', []).length} suscripciones.`);
  } catch (e) {
    abrirPanel('No se pudo entrar', `${e.message} Inténtalo otra vez.`);
  }
}

async function traerSuscripciones() {
  mem.guardar('suscritos', await Google.suscripciones());
  actualizar();
}

// ---- Modo niños: la clave son 4 flechas, porque el control del Fire TV no tiene números ----

const FLECHAS = { arriba: '▲', abajo: '▼', izq: '◀', der: '▶' };

function pedirClave() {
  const dentro = enNinos();
  if (!dentro && !armarCanales({ files, catalogo: CATALOGO, suscritos: mem.leer('suscritos', []), favoritos: [], aptos: mem.leer('aptos', []), ninos: true }).length) {
    return abrirPanel('Primero elige sus canales', `${Nativo.web ? 'Haz clic derecho o deja presionado un canal' : 'Ponte sobre un canal, presiona el botón ☰'} y márcalo como apto para niños. En la pestaña Niños hay varios.`);
  }
  clave = '';
  $('claveTitulo').textContent = dentro ? 'Salir del modo niños' : 'Modo niños';
  const como = Nativo.web ? 'Toca 4 flechas o escribe 4 números.' : 'Presiona 4 flechas del control.';
  $('claveTexto').textContent = dentro ? `Pon tu clave para salir. ${como}` : `Inventa una clave: la vas a necesitar para salir. ${como}`;
  $('clave').hidden = false;
  pintarClave();
  Sonido.elegir();
}

function pintarClave() {
  [...$('flechas').children].forEach((c, i) => { c.textContent = clave[i] || ''; c.className = clave[i] ? 'puesta' : ''; });
}

/** Flechas (o números en la web). Atrás borra la última; sin nada que borrar, cierra. */
function teclaClave(t) {
  const signo = FLECHAS[t] || (/^\d$/.test(t) ? t : '');
  if (!signo && t !== 'atras') return;
  Sonido[signo ? 'mover' : 'cerrar']();
  if (!signo && !clave) { clave = null; $('clave').hidden = true; return; }
  clave = signo ? clave + signo : clave.slice(0, -1);
  pintarClave();
  if (clave.length < 4) return;
  const dentro = enNinos();
  if (dentro && clave !== mem.leer('claveNinos', '')) {
    clave = '';
    $('claveTexto').textContent = 'Esa no es la clave. Inténtalo otra vez.';
    return pintarClave();
  }
  if (!dentro) mem.guardar('claveNinos', clave);
  clave = null;
  $('clave').hidden = true;
  guardarPunto();
  mem.guardar('modoNinos', !dentro);
  canales = armar();
  if (visible('menu')) cerrarMenu();
  pestana = 'inicio';
  sintonizar(0);
}
