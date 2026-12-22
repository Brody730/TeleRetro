const assert = require('assert');
const { leerCsv, tema, hechoConIA, porTema, armarCanales, comerciales, preferidos, avanzar } = require('../src/main/assets/canales.js');

const id = c => 'UC' + c.repeat(22);
const csv = `ID del canal,URL del canal,Título del canal\r\n${id('a')},http://x,Uno\r\n${id('b')},http://x,"Dos, el ""bueno"""\r\n\r\nbasura`;
assert.deepStrictEqual(leerCsv(csv).map(c => c.nombre), ['Uno', 'Dos, el "bueno"']);
assert.deepStrictEqual(leerCsv(''), []);

const files = ['Pelis/Serie/Cap 10.mp4', 'Pelis/Serie/Cap 2.mp4', 'suelto.mkv', 'Nin\u0303os/a.mp4', 'Comerciales/x.mp4', 'comerciales/y.PNG', 'Pelis/portada.jpg']
  .map((ruta, i) => ({ id: i, ruta }));
const base = { files, suscritos: leerCsv(csv), catalogo: [{ id: id('b'), nombre: 'Repetido', seccion: 'Para descubrir' }, { id: id('c'), nombre: 'Tres', seccion: 'Para descubrir' }], favoritos: [], aptos: [], ninos: false };
const nombres = o => armarCanales({ ...base, ...o }).map(c => c.nombre);
const todos = armarCanales(base);
assert.deepStrictEqual(nombres({}), ['Nin\u0303os', 'Pelis', 'USB', 'Uno', 'Dos, el "bueno"', 'Tres']); // el suscrito no se repite
assert.deepStrictEqual(todos[1].files.map(f => f.id), [1, 0]); // Cap 2 antes que Cap 10, sin la portada
assert.strictEqual(todos[3].lista, 'UULF' + 'a'.repeat(22));
assert.deepStrictEqual(comerciales(files).map(f => f.id), [4, 5]);

// Una imagen con el mismo nombre que el video es su portada.
const conPortada = armarCanales({ ...base, files: [{ id: 0, ruta: 'P/a.b.mp4' }, { id: 1, ruta: 'P/a.b.jpg' }, { id: 2, ruta: 'P/c.mp4' }] })[0].files;
assert.deepStrictEqual(conPortada.map(f => f.portada), [1, undefined]);

// Temas: gana lo preciso sobre lo general, y los grupos chicos se juntan sin perder canales.
const wiki = (...t) => t.map(x => 'https://en.wikipedia.org/wiki/' + x);
assert.strictEqual(tema(wiki('Lifestyle_(sociology)', 'Food')), 'Cocina');
assert.strictEqual(tema(wiki('Entertainment', 'Action_game')), 'Videojuegos');
assert.strictEqual(tema(undefined), 'Más canales');
const grupos = porTema([...'aab'].map(x => ({ tema: 'Humor', x })).concat({ tema: 'Fe', x: 'f' }, { x: 'g' }));
assert.deepStrictEqual(grupos.map(([t, cs]) => [t, cs.length]), [['Humor', 3], ['Más canales', 2]]);

// Los favoritos van primero y no se duplican.
assert.deepStrictEqual(nombres({ favoritos: [id('c'), 'usb:Pelis'] }), ['Pelis', 'Tres', 'Nin\u0303os', 'USB', 'Uno', 'Dos, el "bueno"']);

// Lo hecho con IA va al final, aunque los favoritos mandan. Un canal en vivo no lleva lista de videos.
const esIA = c => [id('a'), id('c')].includes(c.id);
assert.deepStrictEqual(nombres({ esIA, favoritos: [id('c')] }), ['Tres', 'Nin\u0303os', 'Pelis', 'USB', 'Dos, el "bueno"', 'Uno']);
assert.strictEqual(armarCanales({ ...base, catalogo: [{ id: 'vivo:' + id('b'), vivo: id('b'), nombre: 'Tele' }] }).pop().lista, undefined);
for (const t of ['Música generada con IA', 'Historias creadas con inteligencia artificial', 'AI-generated stories', 'Todo hecho totalmente con IA', 'Los mejores videos con IA', 'AI Music 24/7']) assert(hechoConIA(t), t);
for (const t of ['Noticias de inteligencia artificial', 'Aprende a usar la IA', 'Nada de esto está hecho con IA', 'Made without AI. Art made by hand', 'Historias con Ian', 'Caída en vivo', '', undefined]) assert(!hechoConIA(t), t);

// El modo niños jamás muestra algo no aprobado, ni aunque sea favorito.
assert.deepStrictEqual(nombres({ ninos: true, aptos: [id('c')], favoritos: [id('a')] }), ['Nin\u0303os', 'Tres']);
assert.deepStrictEqual(nombres({ ninos: true, files: [] }), []);

// La programación sigue corriendo: 130 s después de a=100, b=20 y c=60 vas en el segundo 10 de c, y al final da la vuelta.
const d = { a: 100, b: 20, c: 60 };
assert.deepStrictEqual(avanzar(['a', 'b', 'c'], 0, 130, d), { i: 2, t: 10 });
assert.deepStrictEqual(avanzar(['a', 'b', 'c'], 2, 65, d), { i: 0, t: 5 });
assert.deepStrictEqual(avanzar(['a', 'x', 'c'], 0, 500, d), { i: 1, t: 400 }); // duración desconocida: ahí se detiene
assert.deepStrictEqual(avanzar(['a'], 0, 250, d), { i: 0, t: 50 });
assert.deepStrictEqual(preferidos({ [id('a')]: 400, [id('b')]: 9000, [id('c')]: 20, 'usb:Pelis': 9999 }, [id('d'), id('b')]), [id('b'), id('a'), id('d')], 'lo que más ves, sin repetir y completado con favoritos');

const { elegir } = require('../descargas.js');
const v = (i, duration = 600, availability = null) => ({ id: i, duration, availability });
assert.deepStrictEqual(elegir([[v('a1'), v('a2'), v('a3')], [v('b1', 9000), v('b2', 60, 'subscriber_only'), v('b3')]], new Set(['a1']), 3).map(x => x.id), ['a2', 'b3', 'a3']);

// El código QR: estos dibujos ya se leyeron bien con un lector aparte (OpenCV), así que no deben cambiar.
const { qr } = require('../src/main/assets/qr.js');
const huella = t => require('crypto').createHash('sha1').update(qr(t).join('')).digest('hex').slice(0, 12);
assert.deepStrictEqual(['http://192.168.1.38:8123/control#123456', 'x'.repeat(62)].map(huella), ['a5ffe64968e4', '2dc975888524']);
assert.throws(() => qr('x'.repeat(63)));

console.log('ok');
