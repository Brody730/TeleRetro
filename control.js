// Control remoto: la pantalla se queda escuchando y el celular le manda teclas. Se encuentran con un código de 6 números.
// La app de Android hace lo mismo por su cuenta en Control.java.
const dgram = require('dgram'), os = require('os');
const teles = new Map();  // código -> { r, estado }
const curiosos = new Map(); // ip -> { codigos equivocados, hasta cuándo se cuentan }

/** Dirección de esta compu en el wifi, sin confundirla con la de una VPN. */
const direccion = () => new Promise(listo => {
  const casa = Object.values(os.networkInterfaces()).flat()
    .filter(d => d.family === 'IPv4' && !d.internal && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(d.address)).map(d => d.address);
  const s = dgram.createSocket('udp4'), fin = ip => { s.close(); listo(casa.includes(ip) ? ip : casa[0] || 'localhost'); };
  s.once('error', () => fin(''));
  s.connect(53, '1.1.1.1', () => fin(s.address().address)); // no manda nada: solo pregunta por cuál red saldría
});

function cuerpo(q, maximo, alLeer) {
  let texto = '';
  q.setEncoding('utf8');
  q.on('data', d => { texto += d; if (texto.length > maximo) q.destroy(); });
  q.on('end', () => alLeer(texto));
}

/** Diez códigos distintos equivocados en un minuto: es alguien adivinando. */
function adivinando(ip, codigo) {
  let x = curiosos.get(ip);
  if (!x || Date.now() > x.hasta) curiosos.set(ip, x = { codigos: new Set(), hasta: Date.now() + 60e3 });
  if (codigo) x.codigos.add(codigo);
  return x.codigos.size >= 10;
}

function control(q, r, url) {
  const ruta = url.pathname.slice('/control'.length), codigo = url.searchParams.get('c') || '', ip = q.socket.remoteAddress;
  if (!/^\d{6}$/.test(codigo)) return r.writeHead(400).end();

  if (ruta === '/tele' && q.method === 'GET') {
    const yo = { r, estado: '{}' }, latido = setInterval(() => r.write(':\n\n'), 25e3);
    teles.set(codigo, yo);
    r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    q.on('close', () => { clearInterval(latido); if (teles.get(codigo) === yo) teles.delete(codigo); });
    return direccion().then(casa => r.write(`data: ${JSON.stringify({ url: `http://${casa}:${q.socket.localPort}/control` })}\n\n`));
  }

  if (adivinando(ip)) return r.writeHead(429).end();
  const tele = teles.get(codigo);
  if (!tele) { adivinando(ip, codigo); return r.writeHead(404).end(); }
  if (ruta === '/estado' && q.method === 'GET') return r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(tele.estado);
  if (q.method !== 'POST' || !['/estado', '/orden'].includes(ruta)) return r.writeHead(404).end();
  cuerpo(q, 2000, texto => {
    let dato;
    try { dato = JSON.parse(texto) || {}; } catch (e) { return r.writeHead(400).end(); }
    if (ruta === '/estado') tele.estado = JSON.stringify(dato); else tele.r.write(`data: ${JSON.stringify({ t: dato.t, r: dato.r, texto: dato.texto })}\n\n`);
    r.writeHead(204).end();
  });
}

module.exports = { control, cuerpo, direccion };
