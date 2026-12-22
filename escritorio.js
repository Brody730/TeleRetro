// TeleRetro para Windows, Mac y Linux: enciende servidor.js y lo enseña en su propia ventana.
const { app, BrowserWindow, Menu, dialog, session } = require('electron'), path = require('path');
const { iniciar } = require('./servidor.js');
const TELE = 'http://localhost:8123/';
const ANUNCIOS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com']; // los mismos que MainActivity.java

let ventana;

async function abrir() {
  try {
    await iniciar({ destino: path.join(app.getPath('videos'), 'TeleRetro'), datos: app.getPath('userData') });
  } catch (e) {
    dialog.showErrorBox('TeleRetro', e.code === 'EADDRINUSE' ? 'Ya hay una TeleRetro encendida en esta compu. Ciérrala y vuelve a abrir esta.' : e.message);
    return app.quit();
  }
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  session.defaultSession.webRequest.onBeforeRequest({ urls: [...ANUNCIOS.map(a => `*://*.${a}/*`), '*://*/pagead/*'] }, (d, seguir) => seguir({ cancel: true }));
  session.defaultSession.setPermissionRequestHandler((w, permiso, responder) => responder(permiso === 'fullscreen'));
  ventana = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, minWidth: 380, minHeight: 300, backgroundColor: '#10151b', title: 'TeleRetro',
    icon: path.join(__dirname, 'src/main/assets/icono-512.png'),
    webPreferences: { sandbox: true, autoplayPolicy: 'no-user-gesture-required' },
  });
  // La ventana solo enseña la tele: YouTube no puede llevarla a otra página ni abrir otras.
  ventana.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(TELE)) e.preventDefault(); });
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ventana.loadURL(TELE);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(abrir);
}
