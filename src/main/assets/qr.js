'use strict';
/** Código QR versión 4-M (33 × 33). Le caben 62 letras, de sobra para la dirección del control. Devuelve renglones de unos y ceros. */
function qr(texto) {
  const N = 33, datos = [...new TextEncoder().encode(texto)], bin = (n, largo) => n.toString(2).padStart(largo, '0');
  if (datos.length > 62) throw new Error('No cabe en el código QR');
  let bits = '0100' + bin(datos.length, 8) + datos.map(d => bin(d, 8)).join('') + '0000';
  const bytes = bits.padEnd(512, 'x').match(/.{8}/g).filter(b => !b.includes('x')).map(b => parseInt(b, 2));
  for (let i = 0; bytes.length < 64; i++) bytes.push(i % 2 ? 17 : 236);

  // Corrección de errores (Reed-Solomon): dos bloques de 32 bytes con 18 de respaldo cada uno.
  const exp = [], log = [];
  for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x = x * 2 ^ (x > 127 ? 0x11d : 0); }
  const por = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let generador = [1];
  for (let i = 0; i < 18; i++) generador = [...generador, 0].map((g, k) => g ^ (k ? por(generador[k - 1], exp[i]) : 0));
  const respaldo = bloque => {
    const r = [...bloque, ...Array(18).fill(0)];
    for (let i = 0; i < 32; i++) { const f = r[i]; generador.forEach((g, k) => { r[i + k] ^= por(g, f); }); }
    return r.slice(32);
  };
  const bloques = [bytes.slice(0, 32), bytes.slice(32)], respaldos = bloques.map(respaldo);
  bits = '';
  for (let i = 0; i < 32; i++) for (const b of bloques) bits += bin(b[i], 8);
  for (let i = 0; i < 18; i++) for (const b of respaldos) bits += bin(b[i], 8);

  // Dibujos fijos: tres esquinas, un cuadro de alineación, las líneas punteadas y el formato (M, máscara 0).
  const m = Array.from({ length: N }, () => Array(N).fill(null));
  const poner = (f, c, v) => { if (f >= 0 && c >= 0 && f < N && c < N) m[f][c] = +v; };
  for (const [f, c] of [[3, 3], [3, N - 4], [N - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) poner(f + y, c + x, ![2, 4].includes(Math.max(Math.abs(x), Math.abs(y))));
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) poner(26 + y, 26 + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < N - 8; i++) { poner(6, i, i % 2 === 0); poner(i, 6, i % 2 === 0); }
  const formato = '101010000010010';
  for (let i = 0; i < 15; i++) {
    poner(i < 6 ? i : i < 8 ? i + 1 : N - 15 + i, 8, formato[14 - i]);
    poner(8, i < 8 ? N - 1 - i : i === 8 ? 7 : 14 - i, formato[14 - i]);
  }
  poner(N - 8, 8, 1);

  // Los datos suben y bajan en zigzag, de dos en dos columnas, desde la esquina de abajo a la derecha.
  let n = 0;
  for (let c = N - 1, sube = true; c > 0; c -= 2, sube = !sube) {
    if (c === 6) c--;
    for (let i = 0; i < N; i++) for (const x of [c, c - 1]) {
      const f = sube ? N - 1 - i : i;
      if (m[f][x] === null) m[f][x] = +(bits[n++] === '1') ^ +((f + x) % 2 === 0);
    }
  }
  return m.map(f => f.join(''));
}
if (typeof module !== 'undefined') module.exports = { qr };
