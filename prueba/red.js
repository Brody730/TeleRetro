// Prueba el servidor de la compu y el control remoto, el de aquí y el de Android (Control.java), con peticiones de verdad.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const { iniciar } = require('../servidor.js'), descargas = require('../descargas.js'), { direccion } = require('../control.js');

const pedir = (base, ruta, { cuerpo, ...o } = {}) => new Promise((listo, fallo) => {
  const q = http.request(base + ruta, { agent: false, ...o }, r => {
    let t = '';
    r.on('data', d => { t += d; }).on('end', () => listo({ codigo: r.statusCode, texto: t, cabeceras: r.headers }));
  });
  q.on('error', fallo).end(cuerpo);
});
const json = o => ({ method: 'POST', cuerpo: JSON.stringify(o) });

/** Lo que debe cumplir cualquiera de los dos controles. `recibidas` da la última orden que llegó a la tele. */
async function revisarControl(base, recibida) {
  assert.match((await pedir(base, '/control')).texto, /Control de TeleRetro/);
  assert.strictEqual((await pedir(base, '/control/orden?c=123456', json({ t: 'arriba', r: false }))).codigo, 204);
  assert.strictEqual((await recibida()).t, 'arriba');
  assert.strictEqual((await pedir(base, '/control/orden?c=123456', json({ texto: 'niños "ñ" 😀' }))).codigo, 204);
  assert.strictEqual((await recibida()).texto, 'niños "ñ" 😀');
  assert.strictEqual((await pedir(base, '/control/orden?c=123456', { ...json({ t: 'ok' }), headers: { Origin: 'http://malo.com' } })).codigo, 403, 'otra página no puede mandar teclas');
  assert.strictEqual((await pedir(base, '/control/orden?c=123456', { ...json({ t: 'ok' }), headers: { Host: 'malo.com:8123' } })).codigo, 403);
  assert.strictEqual((await pedir(base, '/control/estado')).codigo, 400);
  assert.strictEqual((await pedir(base, '/control/orden?c=123456')).codigo, 404, 'las órdenes solo van por POST');
  for (let i = 0; i < 10; i++) assert.strictEqual((await pedir(base, '/control/estado?c=00000' + i)).codigo, 404);
  assert.strictEqual((await pedir(base, '/control/estado?c=123456')).codigo, 429, 'adivinar códigos se bloquea');
}

(async () => {
  // La compu
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'teleretro-')), destino = path.join(carpeta, 'videos');
  fs.mkdirSync(path.join(destino, 'Canal'), { recursive: true });
  fs.writeFileSync(path.join(destino, 'Canal', 'a.mp4'), 'x'.repeat(1000));
  fs.writeFileSync(path.join(carpeta, 'secreto.mp4'), 'no');
  const auto = n => ({ id: n, ruta: path.join(destino, 'Canal', n + '.mp4'), bytes: 6e9 }), hay = n => fs.existsSync(path.join(destino, 'Canal', n));
  for (const n of ['viejo.mp4', 'viejo.jpg', 'nuevo.mp4']) fs.writeFileSync(path.join(destino, 'Canal', n), 'x');
  fs.writeFileSync(path.join(carpeta, 'guardados.json'), JSON.stringify([{ ...auto('viejo'), cuando: Date.now() - 8 * 86400e3 }, { ...auto('nuevo'), cuando: Date.now() }]));
  const s = await iniciar({ puerto: 0, destino, datos: carpeta }), puerto = s.address().port;
  const aqui = 'http://127.0.0.1:' + puerto, wifi = `http://${await direccion()}:${puerto}`;

  const tele = [];
  const oreja = http.get(aqui + '/control/tele?c=123456', r => r.setEncoding('utf8').on('data', d => { for (const m of d.matchAll(/^data: (.*)$/gm)) tele.push(JSON.parse(m[1])); }));
  const recibida = async () => { for (let i = 0; i < 40 && !tele.length; i++) await new Promise(r => setTimeout(r, 50)); return tele.shift(); };
  assert.match((await recibida()).url, /^http:\/\/[\w.]+:\d+\/control$/);
  await pedir(aqui, '/control/estado?c=123456', json({ nombre: 'DW' }));
  assert.strictEqual(JSON.parse((await pedir(aqui, '/control/estado?c=123456')).texto).nombre, 'DW');
  await revisarControl(aqui, recibida);

  const mio = { method: 'POST', headers: { 'X-TeleRetro': '1' } };

  // Lo que se guarda solo: al llenarse el espacio se renueva lo automático viejo y nunca lo tuyo
  assert.strictEqual((await pedir(aqui, '/ajuste?nombre=gigas&valor=5', mio)).codigo, 204);
  assert.strictEqual((await pedir(aqui, '/ajuste?nombre=gigas&valor=9999', mio)).codigo, 400);
  assert.strictEqual((await pedir(aqui, '/ajuste?nombre=calidad&valor=__proto__', mio)).codigo, 400);
  assert.strictEqual(descargas.hayLugar(), false, 'lo nuevo ya llena el espacio');
  assert.deepStrictEqual([hay('viejo.mp4'), hay('viejo.jpg'), hay('nuevo.mp4'), hay('a.mp4')], [false, false, true, true]);
  assert.strictEqual((await pedir(aqui, '/vaciar', mio)).codigo, 204);
  assert.strictEqual(descargas.hayLugar(), true);
  assert.strictEqual((await pedir(aqui, '/gustos', { ...mio, cuerpo: 'UCaaa,--exec' })).codigo, 204, 'apagado no hace nada');

  assert.deepStrictEqual(JSON.parse((await pedir(aqui, '/descargas')).texto).files, ['Canal/a.mp4']);
  assert.strictEqual((await pedir(aqui, '/descargas/Canal/a.mp4', { headers: { Range: 'bytes=0-9' } })).texto, 'x'.repeat(10));
  assert.strictEqual((await pedir(aqui, '/descargas/..%2fsecreto.mp4')).codigo, 403);
  assert.strictEqual((await pedir(aqui, '/descargar?id=aaaaaaaaaaa', { method: 'POST' })).codigo, 400, 'otra página no puede pedir descargas');
  assert.strictEqual((await pedir(aqui, '/acceso', { ...mio, cuerpo: 'nada' })).codigo, 400);
  await pedir(aqui, '/acceso', { ...mio, cuerpo: "id: '1-a.apps.googleusercontent.com', secreto: 'GOCSPX-prueba'" });
  assert.match((await pedir(aqui, '/acceso-google.js')).texto, /GOCSPX-prueba/);
  if (!wifi.includes('localhost')) {
    assert.strictEqual((await pedir(wifi, '/')).codigo, 200);
    assert.strictEqual((await pedir(wifi, '/descargas')).codigo, 403, 'nadie más ve tus videos si no los compartes');
    assert.strictEqual((await pedir(wifi, '/acceso-google.js')).texto, '');
    await pedir(aqui, '/ajuste?nombre=compartir&valor=1', mio);
    assert.strictEqual((await pedir(wifi, '/descargas/Canal/a.mp4')).texto.length, 1000);
    assert.strictEqual((await pedir(wifi, '/ajuste?nombre=compartir&valor=0', mio)).codigo, 403);
    assert.strictEqual((await pedir(wifi, '/descargar?id=aaaaaaaaaaa', mio)).codigo, 403);
  }
  oreja.destroy();
  s.close();
  fs.rmSync(carpeta, { recursive: true });
  console.log('compu ok');

  // Android
  const clases = fs.mkdtempSync(path.join(os.tmpdir(), 'teleretro-java-')), raiz = path.join(__dirname, '..');
  const javac = spawnSync('javac', ['-encoding', 'UTF-8', '-d', clases, 'src/main/java/mx/teleretro/Control.java', 'prueba/ProbarControl.java'], { cwd: raiz, encoding: 'utf8' });
  if (javac.error) return console.log('sin Java: no se probó el control de Android');
  assert.strictEqual(javac.status, 0, javac.stderr);
  await new Promise((listo, fallo) => { const p = http.createServer().once('error', () => fallo(new Error('Cierra TeleRetro antes de correr las pruebas: usan el mismo puerto.'))).listen(8123, () => p.close(listo)); });
  const java = spawn('java', ['-cp', clases, 'mx.teleretro.ProbarControl'], { cwd: raiz });
  await new Promise((listo, fallo) => { java.stdout.once('data', listo); java.once('exit', () => fallo(new Error('el control de Android no abrió'))); });
  try {
    const base = 'http://127.0.0.1:8123';
    await revisarControl(base, async () => JSON.parse((await pedir(base, '/control/estado?c=123456')).texto));
  } finally { java.stdin.end('\n'); java.kill(); }
  setTimeout(() => fs.rmSync(clases, { recursive: true, force: true }), 500);
  console.log('android ok');
})().catch(e => { console.error(e); process.exit(1); });
