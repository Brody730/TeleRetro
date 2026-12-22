'use strict';
// Funciones puras: arman la lista de canales y su programación. Se prueban con `npm test`.

const sinAcentos = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esFoto = ruta => /\.(jpe?g|png)$/i.test(ruta);

/** Lee el CSV de suscripciones de Google Takeout, sin importar el idioma del encabezado. */
function leerCsv(texto) {
  return texto.split(/\r?\n/)
    .map(linea => /^\uFEFF?"?(UC[\w-]{22})"?,[^,]*,(.*)$/.exec(linea.trim()))
    .filter(Boolean)
    .map(m => ({ id: m[1], nombre: m[2].replace(/^"|"$/g, '').replace(/""/g, '"') }));
}

/** Cada carpeta de primer nivel es un canal; los videos sueltos van al canal "USB". */
function leerCarpetas(files) {
  const canales = new Map(), sinTipo = ruta => ruta.replace(/\.\w+$/, '');
  const portadas = new Map(files.filter(f => esFoto(f.ruta)).map(f => [sinTipo(f.ruta), f.id])); // "Peli.jpg" es la portada de "Peli.mp4"
  for (const f of files) {
    if (esFoto(f.ruta)) continue;
    const corte = f.ruta.indexOf('/');
    const nombre = corte < 0 ? 'USB' : f.ruta.slice(0, corte);
    if (sinAcentos(nombre) === 'comerciales') continue;
    if (!canales.has(nombre)) canales.set(nombre, { id: 'usb:' + nombre, nombre, files: [] });
    canales.get(nombre).files.push({ ...f, portada: portadas.get(sinTipo(f.ruta)) });
  }
  const enOrden = (a, b) => a.localeCompare(b, 'es', { numeric: true });
  for (const c of canales.values()) c.files.sort((a, b) => enOrden(a.ruta, b.ruta));
  return [...canales.values()].sort((a, b) => enOrden(a.nombre, b.nombre));
}

// YouTube describe cada canal con artículos de Wikipedia. Gana el primer tema que coincida: van del más preciso al más general.
const TEMAS = [
  ['Videojuegos', /game|esport/i], ['Música', /music|hip_hop|jazz|reggae/i], ['Deportes', /sport|football|basketball|boxing|wrestling|martial|tennis|golf/i],
  ['Cocina', /food/i], ['Autos', /vehicle/i], ['Tecnología', /technology/i], ['Fe', /religion/i], ['Cine y series', /film|television/i],
  ['Humor', /humou?r/i], ['Viajes', /tourism/i], ['Salud y ejercicio', /fitness|health/i], ['Animales', /\/pet/i],
  ['Noticias y política', /politic|military/i], ['Negocios', /business/i], ['Moda y belleza', /fashion|beauty|attractiveness/i],
  ['Aprender', /knowledge/i], ['Arte y pasatiempos', /hobby|performing/i], ['Estilo de vida', /lifestyle|society/i], ['Entretenimiento', /entertainment/i],
];
const tema = articulos => (TEMAS.find(([, patron]) => (articulos || []).some(a => patron.test(a))) || ['Más canales'])[0];

/** Agrupa los canales por tema, del más lleno al más vacío. Los temas con uno o dos canales se juntan al final. */
function porTema(canales) {
  const grupos = new Map();
  for (const c of canales) grupos.set(c.tema || 'Más canales', [...(grupos.get(c.tema || 'Más canales') || []), c]);
  const suma = [...grupos].filter(([t, cs]) => cs.length > 2 && t !== 'Más canales').sort((a, b) => b[1].length - a[1].length);
  const puestos = new Set([].concat(...suma.map(([, cs]) => cs))), resto = canales.filter(c => !puestos.has(c));
  return resto.length ? [...suma, ['Más canales', resto]] : suma;
}

// YouTube casi nunca avisa. Se busca lo que el canal dice de sí mismo; hablar de la IA no cuenta, solo estar hecho con ella.
const CON_IA = /\b(generad|cread|hech|producid|animad)[oa]s? (\w+mente )?(con|por|usando|mediante) (ia|ai|inteligencia artificial)\b|\b(videos?|historias?|musica|canciones|imagenes|voz|voces|animaciones|peliculas?) (con|por) (ia|inteligencia artificial)\b|\bai[- ]generated\b|\b(made|created|generated) (with|by|using) (ai|artificial intelligence)\b|\bai (music|videos?|stories|covers?|animations?)\b/;
function hechoConIA(texto) {
  const t = sinAcentos(texto || ''), m = CON_IA.exec(t);
  return !!m && !/\b(no|nada|sin|nunca|jamas|ningun\w*|not|never|without)\b[^.\n]*$/.test(t.slice(Math.max(0, m.index - 40), m.index));
}

/** Orden para cambiar de canal: favoritos, lo que funciona sin internet, suscripciones y catálogo; lo hecho con IA, hasta el final. En modo niños solo lo aprobado. */
function armarCanales({ files, suscritos, catalogo, favoritos, aptos, ninos, esIA = () => false }) {
  const mios = new Set(suscritos.map(c => c.id));
  const todos = [
    ...leerCarpetas(files).map(c => ({ ...c, seccion: 'Mis videos' })),
    ...suscritos.map(c => ({ ...c, seccion: 'Mis canales' })),
    ...catalogo.filter(c => !mios.has(c.id)),
    // UULF + id = solo videos largos del canal, sin Shorts ni directos.
  ].map(c => (c.files || c.vivo ? c : { ...c, lista: 'UULF' + c.id.slice(2) }));
  if (ninos) return todos.filter(c => aptos.includes(c.id) || (c.files && sinAcentos(c.nombre) === 'ninos'));
  const fav = c => favoritos.includes(c.id);
  const resto = todos.filter(c => !fav(c));
  return [...todos.filter(fav), ...resto.filter(c => !esIA(c)), ...resto.filter(esIA)];
}

/** De qué canales se guardan videos solos: los cinco que más ves (cinco minutos o más) y, si faltan, tus favoritos. */
function preferidos(vistas, favoritos) {
  const vistos = Object.keys(vistas).filter(id => vistas[id] >= 300).sort((a, b) => vistas[b] - vistas[a]);
  return [...new Set([...vistos, ...favoritos])].filter(id => /^UC[\w-]{22}$/.test(id)).slice(0, 5);
}

const comerciales = files => files.filter(f => sinAcentos(f.ruta).startsWith('comerciales/'));

/** Mientras no ves un canal, su programación sigue: pasa de video en video hasta donde se conozcan las duraciones. */
function avanzar(claves, i, t, duraciones) {
  while (duraciones[claves[i]] > 0 && t >= duraciones[claves[i]]) {
    t -= duraciones[claves[i]];
    i = (i + 1) % claves.length;
  }
  return { i, t };
}

if (typeof module !== 'undefined') module.exports = { leerCsv, tema, hechoConIA, porTema, armarCanales, comerciales, preferidos, esFoto, avanzar };
