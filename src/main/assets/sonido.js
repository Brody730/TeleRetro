'use strict';
// Burbujas hechas con osciladores: no hay archivos de audio.
const Sonido = (() => {
  let ac = null, salida, goteo = 0;

  function listo() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      salida = ac.createGain();
      salida.gain.value = .28;
      const eco = ac.createDelay(1), filtro = ac.createBiquadFilter(), vuelta = ac.createGain();
      eco.delayTime.value = .16; filtro.type = 'lowpass'; filtro.frequency.value = 1800; vuelta.gain.value = .3;
      salida.connect(ac.destination);
      salida.connect(eco); eco.connect(filtro); filtro.connect(vuelta); vuelta.connect(eco); vuelta.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac.currentTime + .01;
  }

  function gota(cuando, grave, sube, dura, fuerza) {
    const o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(grave, cuando);
    o.frequency.exponentialRampToValueAtTime(grave * sube, cuando + dura);
    v.gain.setValueAtTime(.0001, cuando);
    v.gain.exponentialRampToValueAtTime(fuerza, cuando + .012);
    v.gain.exponentialRampToValueAtTime(.0001, cuando + dura);
    o.connect(v); v.connect(salida);
    o.start(cuando); o.stop(cuando + dura + .02);
  }

  function burbujas(cuantas, grave, cada) {
    const t = listo();
    for (let i = 0; i < cuantas; i++) gota(t + i * cada + Math.random() * cada * .6, grave * (1 + Math.random() * 1.4), 2 + Math.random() * 1.5, .06 + Math.random() * .1, .3 + Math.random() * .3);
  }
  const acorde = (t, notas) => notas.forEach((n, i) => gota(t + i * .09, n, 1.002, 1.1, .35));

  return {
    mover() { gota(listo(), 420, 1.9, .06, .4); },
    elegir() { const t = listo(); gota(t, 330, 2.4, .09, .5); gota(t + .07, 520, 2, .1, .4); },
    cerrar() { gota(listo(), 620, .5, .11, .4); },
    canal() { burbujas(5, 230, .05); },
    arranque() { burbujas(12, 220, .1); acorde(listo() + 1.3, [392, 494, 587, 784]); },
    regreso() { acorde(listo(), [587, 784]); },
    /** Durante el corte: una burbuja de vez en cuando. */
    ambiente(si) {
      clearInterval(goteo);
      if (si) goteo = setInterval(() => burbujas(1 + Math.random() * 3 | 0, 200, .1), 2200);
    },
  };
})();
