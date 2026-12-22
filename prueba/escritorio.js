// electron prueba/escritorio.js [captura.png]: abre la app de escritorio, revisa que encienda y guarda una captura.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), os = require('os'), path = require('path');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'teleretro-app-')));
app.setPath('videos', app.getPath('userData'));
require('../escritorio.js');

setTimeout(async () => {
  const [v] = BrowserWindow.getAllWindows();
  const e = v && await v.webContents.executeJavaScript(`({ web: Nativo.web, encendida: !visible('inicio'), control: control && control.url, nodo: typeof require, canales: canales.length })`);
  console.log(JSON.stringify(e));
  // Lo que dice YouTube adentro de su cuadro. No cuenta como falla: suele negarle los videos a los servidores de GitHub.
  for (const f of v ? v.webContents.mainFrame.framesInSubtree : []) if (f.url.includes('youtube')) console.log('YouTube dice:', await f.executeJavaScript(`JSON.stringify({ error: (document.querySelector('.ytp-error') || {}).innerText, estado: (document.querySelector('.html5-video-player') || {}).className, t: (document.querySelector('video') || {}).currentTime })`).catch(x => x.message));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], (await v.webContents.capturePage()).toPNG());
  app.exit(e && e.web && e.encendida && e.control && e.nodo === 'undefined' && e.canales > 5 ? 0 : 1);
}, 15000);
