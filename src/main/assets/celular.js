'use strict';
// El celular como control: enseña el código QR y obedece lo que manda control.html.
// La conexión la pone web.js en la compu y Control.java en Android.

let control = null; // { url, codigo }

function ponerControl(url, codigo) {
  control = { url, codigo };
  if (visible('menu') && pestana === 'ajustes') pintarMenu(foco && foco.dataset.id);
}

function abrirControl() {
  abrirPanel('Tu celular como control', `Apunta la cámara al código. Los dos aparatos deben estar en el mismo wifi. También puedes abrir ${control.url.replace('http://', '')} y escribir:`, control.codigo);
  const filas = qr(`${control.url}#${control.codigo}`), lienzo = $('panelQr'), c = lienzo.getContext('2d');
  lienzo.width = lienzo.height = filas.length + 8; // cuatro cuadros de orilla blanca, como pide el formato
  c.fillStyle = '#fff';
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.fillStyle = '#000';
  filas.forEach((f, y) => [...f].forEach((v, x) => { if (v === '1') c.fillRect(x + 4, y + 4, 1, 1); }));
  lienzo.hidden = false;
}

/** Título de lo que está sonando. */
function alAire() {
  if (!ch) return visible('inicio') ? { nombre: 'TeleRetro', titulo: 'Enciéndela en la pantalla' } : { nombre: 'TeleRetro', titulo: '' };
  const video = !ch.files && cargado && !corte ? yt.getVideoData() : null;
  return {
    nombre: ch.videos ? ch.titulo : ch.nombre,
    titulo: corte ? 'Corte: volvemos en ' + Math.max(0, corte.queda) + ' segundos' : ch.videos ? ch.nombre : (video && video.title) || (ch.files ? nombreDe(ch.files[idx].ruta) : programaDe(ch).titulo),
  };
}

/** Lo que enseña el celular. */
const estadoControl = () => ({ ...alAire(), imagen: ch ? programaDe(ch).imagen || ch.logo || '' : '', ninos: enNinos() });

const DEL_CONTROL = ['arriba', 'abajo', 'izq', 'der', 'ok', 'atras', 'menu', 'pausa', 'regresar', 'adelantar'];

/** Llega de otro aparato: solo se aceptan teclas conocidas o texto para buscar. */
function orden(o) {
  if (visible('inicio')) return;
  if (!$('panelQr').hidden && visible('panel')) { $('panel').hidden = true; return Sonido.elegir(); } // ya se conectó
  const ventana = ['panel', 'opciones', 'clave', 'recorrido'].some(visible);
  if (typeof o.texto === 'string') {
    if (enNinos() || ventana) return;
    if (!visible('menu')) abrirMenu();
    pestana = 'buscar';
    busqueda.texto = o.texto.slice(0, 80);
    pintarMenu('buscar');
    return buscarVideos('control');
  }
  if (o.t === 'volmas' || o.t === 'volmenos') return Nativo.volumen && Nativo.volumen(o.t === 'volmas' ? 5 : -5);
  if (o.t === 'lista') return ventana ? undefined : tecla(visible('menu') ? 'atras' : 'ok');
  if (o.t === 'atras' && !ventana && !visible('menu') && !enNinos()) return; // desde el celular no se cierra la app sin querer
  if (DEL_CONTROL.includes(o.t)) tecla(o.t, !!o.r);
}
