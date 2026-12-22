'use strict';
// Versión web: hace con el navegador lo que MainActivity.java hace en el Fire TV.

/** Controles para dedo o mouse: aparecen al tocar la pantalla o mover el mouse. En la app de tele solo se ponen si alguien toca. */
function ponerToque(extra) {
  const tele = $('tele');
  document.body.classList.add('toque');
  for (const [dibujo, ayuda, accion] of [['izq', 'Programa anterior', () => tecla('izq')], ['abajo', 'Canal anterior', () => tecla('abajo')], ['arriba', 'Canal siguiente', () => tecla('arriba')], ['der', 'Programa siguiente', () => tecla('der')], ['', 'Menú', abrirMenu], ...extra]) {
    const b = nodo('button');
    if (dibujo) b.appendChild(icono(dibujo)); else b.textContent = ayuda;
    b.title = ayuda;
    b.setAttribute('aria-label', ayuda);
    b.onclick = () => { b.blur(); accion(); };
    $('mando').appendChild(b);
  }
  let quieto = 0;
  const mueve = () => {
    tele.classList.add('mueve');
    clearTimeout(quieto);
    quieto = setTimeout(() => tele.classList.remove('mueve'), 2800);
  };
  for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, mueve);
  mueve();

  $('cerrar').onclick = () => tecla('atras');
  // Tocar el video o el hueco vacío cierra el menú; tocar fuera de una ventana la cierra.
  $('menu').addEventListener('click', e => { if (e.target === $('menu')) tecla('atras'); });
  for (const id of ['opciones', 'panel']) $(id).addEventListener('click', e => { if (e.target === $(id)) tecla('atras'); });

  // La clave de niños también se puede marcar con el mouse o el dedo.
  const teclado = nodo('span');
  teclado.id = 'teclado';
  for (const [t, texto, ayuda] of [['izq', '◀', 'Izquierda'], ['abajo', '▼', 'Abajo'], ['arriba', '▲', 'Arriba'], ['der', '▶', 'Derecha'], ['atras', 'Borrar', 'Borrar o cancelar']]) {
    const b = nodo('button', 'pastilla', texto);
    b.setAttribute('aria-label', ayuda);
    b.onclick = () => tecla(t);
    teclado.appendChild(b);
  }
  $('clave').firstElementChild.appendChild(teclado);
}

if (window.Nativo) {
  document.body.classList.add('ligero');
  addEventListener('pointerdown', () => ponerToque([]), { once: true });
  medir();
  encender();
} else (() => {
  const enTele = /Tizen|Web0S|SMART-?TV|VIDAA|HbbTV|BRAVIA/i.test(navigator.userAgent), enCompu = /Electron/.test(navigator.userAgent);
  document.body.classList.add('web');
  if (enTele) document.body.classList.add('ligero');
  const video = document.createElement('video');
  video.playsInline = true;
  $('halo').after(video);

  let bajados = [], usb = [], abiertos = [], url = '', actual = -1, oculta = 0;
  video.volume = mem.leer('volumen', 100) / 100;
  const soltar = () => { if (url) URL.revokeObjectURL(url); url = ''; };
  const direccion = id => (typeof abiertos[id].de === 'string' ? abiertos[id].de : URL.createObjectURL(abiertos[id].de));

  /** Junta lo descargado con la carpeta abierta y se lo pasa a la tele. */
  function juntar() {
    abiertos = [...usb, ...bajados];
    biblioteca({ files: abiertos.map((a, id) => ({ id, ruta: a.ruta })) });
  }

  window.Nativo = {
    web: true,
    listo() { juntar(); verDescargas().then(avisarGustos); setInterval(avisarGustos, 3600e3); },
    tocar(id, t) {
      soltar();
      actual = id;
      const src = direccion(id);
      if (src.startsWith('blob:')) url = src;
      video.onloadedmetadata = () => {
        const dura = Math.floor(video.duration) || 0;
        if (dura && t >= dura) return archivo('largo', id, dura);
        video.currentTime = t;
        video.play();
        archivo('suena', id, dura);
      };
      video.src = src;
    },
    callar() { video.removeAttribute('src'); video.load(); soltar(); },
    pausar(si) { if (si) video.pause(); else video.play(); },
    saltar(t) { video.currentTime = t; },
    foto: direccion,
    salir() {},
    volumen(cambio) {
      const v = Math.max(0, Math.min(100, mem.leer('volumen', 100) + cambio));
      mem.guardar('volumen', v);
      video.volume = v / 100;
      if (yt) yt.setVolume(v);
      $('volumen').textContent = 'Volumen ' + v;
      $('volumen').hidden = false;
      clearTimeout(oculta);
      oculta = setTimeout(() => { $('volumen').hidden = true; }, 1400);
    },
  };
  video.onended = () => archivo('fin', actual);
  video.onerror = () => { if (video.getAttribute('src')) archivo('error', actual); };
  setInterval(() => { if (!video.paused && !corte) pos = Math.floor(video.currentTime); }, 1000);

  /** Carpeta TeleRetro (o la USB completa) elegida por la persona. Los archivos no salen de su compu. */
  window.abrirCarpeta = async lista => {
    usb = [];
    for (const f of lista) {
      const ruta = (f.webkitRelativePath || f.name).split('/').slice(1).join('/').replace(/^TeleRetro\//i, '');
      if (/^(suscripciones|subscriptions)\.csv$/i.test(ruta)) cargarCsv(await f.text());
      else if (/\.(mp4|m4v|mov|mkv|webm|jpe?g|png)$/i.test(ruta) && !/(^|\/)\./.test(ruta)) usb.push({ ruta, de: f });
    }
    pestana = 'videos';
    juntar();
    if (!canales.some(c => c.files)) return abrirPanel('Sin videos', 'No encontré videos en esa carpeta. Usa archivos MP4.');
    if (!visible('menu')) abrirMenu(); else pintarMenu();
  };

  function cargarCsv(texto) {
    const lista = leerCsv(texto);
    if (!lista.length) return abrirPanel('Archivo equivocado', 'Ese CSV no trae canales. Usa el de suscripciones de Google Takeout.');
    if (Google.dentro()) return;
    mem.guardar('suscritos', lista);
    pestana = 'canales';
    actualizar();
  }

  function elegir(preparar, alElegir) {
    const i = document.createElement('input');
    i.type = 'file';
    preparar(i);
    i.onchange = () => { if (i.files.length) alElegir([...i.files]); };
    i.click();
  }
  const grande = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen());
  if ('webkitdirectory' in document.createElement('input')) Nativo.abrirUsb = () => elegir(i => { i.webkitdirectory = true; }, abrirCarpeta);
  Nativo.ajustes = [
    ['csv', 'Cargar suscripciones', 'Archivo CSV de Google Takeout', () => elegir(i => { i.accept = '.csv'; }, async ([f]) => cargarCsv(await f.text()))],
    ['grande', 'Pantalla completa', 'Entrar o salir', grande],
  ];

  // ---- Descargas: solo existen si la página la abre servidor.js en esta misma compu ----

  const mandar = (ruta, body) => fetch(ruta, { method: 'POST', headers: { 'X-TeleRetro': '1' }, body });

  const CALIDADES = { baja: 'Baja (360p), pesa menos', media: 'Media (720p)', alta: 'Alta (1080p)' };
  const otra = (lista, x) => lista[(lista.indexOf(x) + 1) % lista.length];
  const misGustos = () => preferidos(mem.leer('vistas', {}), favoritos());

  /** Le dice a la compu qué canales ves más. Contesta cuando ya eligió qué guardar. */
  const avisarGustos = () => mandar('gustos', misGustos().join()).then(verDescargas).catch(() => {});

  function ajustesDeCompu({ ajustes: a, solos, puede }) {
    const otros = Nativo.ajustes.filter(x => !['compartir', 'auto', 'calidad', 'gigas', 'vaciar', 'acceso'].includes(x[0]));
    const poner = (nombre, valor) => async () => {
      await mandar(`ajuste?nombre=${nombre}&valor=${valor}`);
      await verDescargas();
      if (visible('menu')) pintarMenu(nombre);
      if (nombre === 'auto' && valor) avisarGustos();
    };
    const nombres = misGustos().map(id => (canales.find(c => c.id === id) || {}).nombre).filter(Boolean);
    const nuevos = [];
    if (puede) {
      nuevos.push(['auto', 'Guardar videos solos', !a.auto ? 'Nunca, yo los descargo' : nombres.length ? 'Sí: ' + nombres.slice(0, 2).join(', ') + (nombres.length > 2 ? ` y ${nombres.length - 2} más` : '') : 'Sí, cuando sepa qué canales ves más', poner('auto', a.auto ? 0 : 1)]);
      nuevos.push(['calidad', 'Calidad al descargar', CALIDADES[a.calidad], poner('calidad', otra(Object.keys(CALIDADES), a.calidad))]);
      if (a.auto) nuevos.push(['gigas', 'Espacio para los que se guardan solos', a.gigas + ' GB', poner('gigas', otra([5, 10, 25, 50], a.gigas))]);
      if (solos.cuantos) nuevos.push(['vaciar', 'Borrar los que se guardaron solos', `${solos.cuantos} ${solos.cuantos === 1 ? 'video' : 'videos'}, ${(solos.bytes / 1e9).toFixed(1)} GB`, () => {
        const b = foco.lastChild;
        if (b.dataset.seguro) return mandar('vaciar').then(verDescargas).then(() => pintarMenu('auto'));
        b.dataset.seguro = 1;
        b.textContent = 'Presiona otra vez para borrarlos';
      }]);
    }
    nuevos.push(['compartir', 'Compartir mis videos', a.compartir ? 'Sí, con las teles de este wifi' : 'No, solo en esta compu', poner('compartir', a.compartir ? 0 : 1)]);
    if (!Google.listo()) nuevos.push(['acceso', 'Cargar acceso de Google', 'Tu archivo acceso-google.js', () => elegir(i => { i.accept = '.js,.json,.txt'; }, async ([f]) => {
      const r = await mandar('acceso', await f.text());
      if (r.ok) location.reload(); else abrirPanel('Archivo equivocado', 'Ahí no viene un acceso de Google. Usa tu archivo acceso-google.js.');
    })]);
    Nativo.ajustes = [...nuevos, ...otros];
  }

  let turno = 0;
  async function verDescargas() {
    const este = ++turno, d = await fetch('descargas').then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!d || !d.files || este !== turno) return;
    Nativo.cola = d.cola;
    if (d.puede) Nativo.descargar = (id, titulo) => mandar(`descargar?${new URLSearchParams({ id, titulo })}`).then(verDescargas);
    if (d.ajustes) ajustesDeCompu(d);
    if (d.files.join() !== bajados.map(a => a.ruta).join()) {
      bajados = d.files.map(ruta => ({ ruta, de: 'descargas/' + ruta.split('/').map(encodeURIComponent).join('/') }));
      juntar();
    } else if (visible('menu')) {
      if (pestana === 'videos' && !enNinos()) pintarMenu(foco && foco.dataset.id); else pintarFicha();
    }
    if (d.cola.some(x => x.estado !== 'error')) setTimeout(() => { if (este === turno) verDescargas(); }, 1500);
  }

  $('encender').hidden = false; // el navegador pide un clic antes de dejar sonar algo
  $('encender').onclick = encender;
  $('encender').focus(); // en una tele basta con presionar OK

  const TECLAS = { ArrowUp: 'arriba', ArrowDown: 'abajo', ArrowLeft: 'izq', ArrowRight: 'der', Enter: 'ok', Escape: 'atras', Backspace: 'atras', m: 'menu', ' ': 'pausa',
    ChannelUp: 'canalmas', ChannelDown: 'canalmenos', MediaPlayPause: 'pausa', MediaPlay: 'pausa', MediaPause: 'pausa', MediaRewind: 'regresar', MediaFastForward: 'adelantar' };
  const REGRESAR = [461, 10009]; // botón Atrás de las teles LG y Samsung
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'INPUT' && !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key) && !REGRESAR.includes(e.keyCode)) return; // está escribiendo
    if (e.target.closest && e.target.closest('#mando, #inicio, #teclado') && (e.key === 'Enter' || e.key === ' ')) return;
    if (e.key === '+' || e.key === '-') return Nativo.volumen(e.key === '+' ? 5 : -5);
    const t = REGRESAR.includes(e.keyCode) ? 'atras' : TECLAS[e.key] || (visible('clave') && /^\d$/.test(e.key) && e.key);
    if (!t) return;
    e.preventDefault();
    if (t === 'atras' && !enNinos() && !['menu', 'panel', 'opciones', 'clave', 'recorrido'].some(visible)) return;
    tecla(t, e.repeat);
  });

  // ---- El celular como control: solo existe si la página la abre servidor.js ----

  const codigo = mem.leer('control', '') || String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
  mem.guardar('control', codigo);
  const oreja = new EventSource('control/tele?c=' + codigo);
  let dicho = '';
  oreja.onmessage = e => {
    const o = JSON.parse(e.data);
    if (!o.url) return orden(o);
    dicho = '';
    ponerControl(o.url, codigo);
  };
  setInterval(() => {
    const e = JSON.stringify(estadoControl());
    if (oreja.readyState !== 1 || e === dicho) return;
    dicho = e;
    fetch('control/estado?c=' + codigo, { method: 'POST', body: e }).catch(() => { dicho = ''; });
  }, 1000);

  medir();
  ponerToque(enTele ? [] : [['grande', 'Pantalla completa', grande]]);
  $('menu').addEventListener('focusin', e => { const b = e.target.closest('button'); if (b && b !== foco) enfocar(b, 'no'); });
  if (!enTele) for (const id of ['pestanas', 'mando', 'encender']) vidrio($(id));
  pintarAmbiente(armar().find(c => c.id === mem.leer('canal', '')) || armar()[0] || {});
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js');
  if (enCompu) encender(); // la app de escritorio no necesita el clic
})();
