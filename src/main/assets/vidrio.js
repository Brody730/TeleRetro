'use strict';
/**
 * Vidrio líquido: dobla la imagen de atrás en las orillas, como una lente. Solo lo dibuja Chromium (Chrome, Edge, Brave);
 * en los demás se queda el vidrio esmerilado del CSS. En la tele no se usa.
 */
function vidrio(el, orilla) {
  if (!navigator.userAgentData) return;
  const S = 'http://www.w3.org/2000/svg', id = 'lente-' + el.id, FUERZA = 56;
  const nuevo = (tipo, datos, dentro) => {
    const e = document.createElementNS(S, tipo);
    for (const [k, v] of Object.entries(datos)) e.setAttribute(k, v);
    return dentro.appendChild(e);
  };
  const svg = nuevo('svg', { width: 0, height: 0, style: 'position:absolute', 'aria-hidden': true }, document.body);
  const filtro = nuevo('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' }, svg);
  const mapa = nuevo('feImage', { x: 0, y: 0, result: 'mapa', preserveAspectRatio: 'none' }, filtro);
  nuevo('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 3, result: 'suave' }, filtro);
  nuevo('feDisplacementMap', { in: 'suave', in2: 'mapa', scale: FUERZA, xChannelSelector: 'R', yChannelSelector: 'G' }, filtro);

  new ResizeObserver(() => {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), borde = Math.min(orilla || h * .42, h / 2);
    const lienzo = document.createElement('canvas'), c = lienzo.getContext('2d');
    lienzo.width = w; lienzo.height = h;
    const imagen = c.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const px = x + .5 - w / 2, py = y + .5 - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
      const esquina = qx > 0 && qy > 0, largo = Math.hypot(qx, qy) || 1;
      const hondo = r - (esquina ? largo : Math.max(qx, qy)), m = hondo < borde ? (1 - Math.max(0, hondo) / borde) ** 2 : 0;
      const nx = esquina ? qx / largo : qx > qy ? 1 : 0, ny = esquina ? qy / largo : qx > qy ? 0 : 1;
      imagen.data[i] = 128 - Math.sign(px) * nx * m * 127;
      imagen.data[i + 1] = 128 - Math.sign(py) * ny * m * 127;
      imagen.data[i + 2] = 128;
      imagen.data[i + 3] = 255;
    }
    c.putImageData(imagen, 0, 0);
    for (const e of [filtro, mapa]) { e.setAttribute('width', w); e.setAttribute('height', h); }
    mapa.setAttribute('href', lienzo.toDataURL());
    el.style.backdropFilter = `url(#${id}) saturate(1.5) brightness(1.06)`;
  }).observe(el);
}
