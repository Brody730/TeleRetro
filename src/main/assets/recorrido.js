'use strict';
// El recorrido de la primera vez: enseña cada botón del control y avanza cuando lo presionas.

const PASOS = [
  // [botón que se ilumina, teclas que valen, título, explicación, cómo se hace en la compu]
  ['canal', ['arriba', 'abajo', 'canalmas', 'canalmenos'], 'Cambia de canal', 'Presiona arriba o abajo en el aro.', 'las flechas de arriba y abajo'],
  ['ok', ['ok'], 'Abre el menú', 'Presiona el botón del centro. Dentro del menú, con ese mismo eliges.', 'Enter'],
  ['video', ['izq', 'der'], 'Cambia de video', 'Presiona izquierda o derecha en el aro para ver otro video del mismo canal.', 'las flechas de los lados'],
  ['menu', ['menu'], 'Marca tus canales', 'Presiona las tres rayitas. También abren el menú, y sobre un canal sirven para ponerlo en favoritos, darlo de alta para niños o avisar que es de IA.', 'la letra M o el clic derecho'],
  ['atras', ['atras'], 'Regresa', 'Presiona atrás para empezar a ver la tele. Este botón cierra el menú y, si no hay menú abierto, sale de la app.', 'Esc'],
];
let vaEn = 0;

function abrirRecorrido() {
  vaEn = 0;
  $('recorrido').hidden = false;
  pintarRecorrido();
}

function pintarRecorrido() {
  const [boton, , titulo, texto, compu] = PASOS[vaEn];
  $('recorridoPaso').textContent = `${vaEn + 1} de ${PASOS.length}`;
  $('recorridoTitulo').textContent = titulo;
  $('recorridoTexto').textContent = texto;
  $('recorridoCompu').textContent = Nativo.web ? `En la compu: ${compu}.` : '';
  $('recorridoSaltar').textContent = vaEn === PASOS.length - 1 ? '' : Nativo.web ? 'Presiona Esc para saltar el recorrido, o toca la pantalla para seguir.' : 'Presiona atrás para saltar el recorrido.';
  for (const b of $('recorrido').querySelectorAll('[data-b]')) b.classList.toggle('aqui', b.dataset.b === boton);
}

/** Avanza con el botón que se está enseñando. El del centro siempre avanza, por si a tu control le falta alguno. */
function teclaRecorrido(t) {
  if (t !== 'atras' && t !== 'ok' && !PASOS[vaEn][1].includes(t)) return;
  if (t !== 'atras' && ++vaEn < PASOS.length) { Sonido.elegir(); return pintarRecorrido(); }
  $('recorrido').hidden = true;
  mem.guardar('recorrido', true);
  Sonido.cerrar();
}

$('recorrido').onclick = () => teclaRecorrido('ok');
