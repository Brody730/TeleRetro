'use strict';
// Entrar con Google como en las teles: aparece un código y se escribe en el celular. Solo pide ver tus suscripciones.
const Google = (() => {
  const PERMISO = 'https://www.googleapis.com/auth/youtube.readonly';
  const pedir = async (ruta, datos) => (await fetch('https://oauth2.googleapis.com/' + ruta, { method: 'POST', body: new URLSearchParams(datos) })).json();
  const esperar = s => new Promise(r => setTimeout(r, s * 1000));
  const ACCESO = typeof ACCESO_GOOGLE === 'undefined' ? {} : ACCESO_GOOGLE; // en los instaladores públicos no viene
  const app = () => ({ client_id: ACCESO.id, client_secret: ACCESO.secreto });
  let intento = 0, pase = '', vence = 0;

  /** Pase temporal: dura una hora y se renueva solo. */
  async function acceso() {
    if (Date.now() < vence) return pase;
    const t = await pedir('token', { ...app(), grant_type: 'refresh_token', refresh_token: mem.leer('google', '') });
    if (t.error === 'invalid_grant') mem.guardar('google', ''); // Google cerró la sesión
    if (!t.access_token) throw new Error('Google cerró la sesión. Entra otra vez en Ajustes.');
    vence = Date.now() + (t.expires_in - 60) * 1000;
    return pase = t.access_token;
  }

  async function api(que, datos) {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${que}?${new URLSearchParams(datos)}`, { headers: { Authorization: 'Bearer ' + await acceso() } });
    const d = await r.json();
    if (r.ok) return d;
    const motivo = ((d.error.errors || [])[0] || {}).reason;
    throw Object.assign(new Error(motivo === 'quotaExceeded' ? 'Se acabaron las búsquedas de hoy. Mañana hay más.' : 'YouTube no respondió bien. Inténtalo otra vez.'), { codigo: r.status });
  }

  /** La búsqueda manda los títulos con códigos como &quot; */
  const limpiar = html => new DOMParser().parseFromString(html, 'text/html').documentElement.textContent;

  return {
    listo: () => !!ACCESO.id,
    dentro: () => !!mem.leer('google', ''),
    cancelar() { intento++; },

    /** Pide un código, lo enseña y espera a que lo escriban. Devuelve false si se canceló. */
    async entrar(ensenar) {
      const este = ++intento;
      const d = await pedir('device/code', { client_id: ACCESO.id, scope: PERMISO });
      if (!d.device_code) throw new Error(d.error_description || d.error || 'Google no dio un código.');
      if (este !== intento) return false;
      ensenar(d.verification_url, d.user_code);
      let cada = d.interval || 5;
      for (const fin = Date.now() + d.expires_in * 1000; Date.now() < fin;) {
        await esperar(cada);
        if (este !== intento) return false;
        const r = await pedir('token', { ...app(), device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }).catch(() => ({ error: 'authorization_pending' }));
        if (este !== intento) return false;
        if (r.refresh_token) { mem.guardar('google', r.refresh_token); return true; }
        if (r.error === 'slow_down') cada += 5;
        else if (r.error === 'access_denied') throw new Error('No se dio permiso.');
        else if (r.error !== 'authorization_pending') throw new Error(r.error_description || r.error);
      }
      throw new Error('El código venció.');
    },

    /** Todas las suscripciones de la cuenta, con su logo y su tema. */
    async suscripciones() {
      const canales = [];
      let pagina = '';
      do {
        const d = await api('subscriptions', { part: 'snippet', mine: true, maxResults: 50, order: 'alphabetical', pageToken: pagina });
        for (const { snippet: s } of d.items) canales.push({ id: s.resourceId.channelId, nombre: s.title, logo: (s.thumbnails.medium || s.thumbnails.default).url });
        pagina = d.nextPageToken || '';
      } while (pagina);
      const temas = {}, ia = {};
      for (let i = 0; i < canales.length; i += 50) {
        const d = await api('channels', { part: 'topicDetails,snippet', maxResults: 50, id: canales.slice(i, i + 50).map(c => c.id) });
        for (const c of d.items || []) {
          temas[c.id] = tema(c.topicDetails && c.topicDetails.topicCategories);
          ia[c.id] = hechoConIA(c.snippet.title + '\n' + c.snippet.description);
        }
      }
      return canales.map(c => ({ ...c, tema: temas[c.id], ia: ia[c.id] }));
    },

    /** Busca videos que se puedan ver fuera de YouTube. Google da 100 búsquedas al día. */
    async buscar(texto) {
      const d = await api('search', { part: 'snippet', type: 'video', videoEmbeddable: true, maxResults: 25, relevanceLanguage: 'es', q: texto });
      return d.items.map(v => ({ id: v.id.videoId, titulo: limpiar(v.snippet.title), canal: limpiar(v.snippet.channelTitle) }));
    },

    /** El video más nuevo de un canal, para su portada, y si su autor declaró que está hecho con IA. */
    async ultimo(canal) {
      for (const lista of ['UULF', 'UU']) {
        const d = await api('playlistItems', { part: 'snippet', maxResults: 1, playlistId: lista + canal.slice(2) }).catch(e => { if (e.codigo !== 404) throw e; });
        if (!d || !d.items.length) continue;
        const { resourceId: { videoId: v }, title: t, description } = d.items[0].snippet;
        const { items: [video] } = await api('videos', { part: 'status', id: v });
        return { v, t, ia: hechoConIA(t + '\n' + description) || !!(video && video.status.containsSyntheticMedia) };
      }
      return { v: '', t: '' };
    },

    salir() {
      pedir('revoke', { token: mem.leer('google', '') }).catch(() => {});
      mem.guardar('google', '');
      vence = 0;
    },
  };
})();
