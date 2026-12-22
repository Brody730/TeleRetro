// electron prueba/escritorio.js [captura.png]: abre la app de escritorio, revisa que encienda y guarda una captura.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), os = require('os'), path = require('path');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'teleretro-app-')));
app.setPath('videos', app.getPath('userData'));
require('../escritorio.js');

setTimeout(async () => {
  const [v] = BrowserWindow.getAllWindows();
  const e = v && await v.webContents.executeJavaScript(`({ web: Nativo.web, encendida: !visible('inicio'), control: control && control.url, nodo: typeof require, canales: canales.length })`);
  console.log(JSON.stringify(e));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], (await v.webContents.capturePage()).toPNG());
  app.exit(e && e.web && e.encendida && e.control && e.nodo === 'undefined' && e.canales > 5 ? 0 : 1);
}, 15000);
