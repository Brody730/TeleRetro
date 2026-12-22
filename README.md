# TeleRetro

Tu propia tele: tus canales de YouTube y tus videos, con tus propios cortes comerciales. Funciona en la compu, el celular y la tele, y tu celular sirve de control remoto.

## Instalar

Los archivos están en la sección **Releases** del repositorio.

| Aparato | Archivo | Qué se puede ver |
|---|---|---|
| Fire TV con Fire OS 5 a 8 | `TeleRetro.apk` | Todo, y videos de la USB sin internet |
| Android TV, Google TV, proyectores con Android | `TeleRetro.apk` | Igual |
| Celular o tableta Android | `TeleRetro.apk` | Igual |
| Windows | `TeleRetro-win-x64.exe` | Todo, y descargar videos |
| Mac | `TeleRetro-mac-arm64.dmg` (M1 o más nueva) o `TeleRetro-mac-x64.dmg` (Intel) | Igual que Windows |
| Linux | `TeleRetro-linux-x86_64.AppImage` o `TeleRetro-linux-amd64.deb` | Igual que Windows |
| LG (webOS), Samsung (Tizen) y otras teles con navegador | No necesitan archivo: ver abajo | Todo, con la compu prendida |
| Roku | `TeleRetro-roku.zip` | Solo los videos de tu compu; Roku no permite YouTube en apps de otros |
| Fire TV con Vega OS (Stick 4K Select, Stick HD 2026, Stick 4K de 3.ª generación) | No acepta apps de fuera de la tienda de Amazon | Conecta la compu por HDMI |

Las apps no están firmadas con un certificado de pago, así que el sistema avisa la primera vez:

- **Windows:** "Más información" > "Ejecutar de todas formas". Si el firewall pregunta, permite solo **redes privadas**: es lo que deja entrar a tu celular.
- **Mac:** Ajustes del Sistema > Privacidad y seguridad > "Abrir igualmente".
- **Linux:** dale permiso de ejecución al AppImage, o instala el `.deb`.
- **Android:** permite instalar apps de origen desconocido.

### Fire TV y Android TV, con Downloader

1. En la compu, dentro de esta carpeta: `node servidor.js`. Te muestra la dirección exacta para Downloader. Usa el `TeleRetro.apk` que está en esta carpeta.
2. En la tele, permite a Downloader instalar apps desconocidas (en Fire TV: Ajustes > Mi Fire TV > Opciones para desarrolladores).
3. Escribe esa dirección en Downloader. Los dos aparatos deben estar en el mismo wifi.

### LG, Samsung y otras teles con navegador

Abre TeleRetro en la compu y entra desde el navegador de la tele a la dirección que sale en Ajustes > Usar mi celular como control, sin el `/control` del final. Por ejemplo `http://192.168.1.50:8123`.

Si la quieres como app con su icono (es la misma, solo recuerda la dirección):

- **LG:** activa la app "Developer Mode" de la tienda de LG e instala `TeleRetro-lg.ipk` con webOS Dev Manager. LG la borra si no renuevas ese modo.
- **Samsung:** Samsung solo acepta apps firmadas con tu propia cuenta. Abre la carpeta `teles/lg-samsung` en Tizen Studio, crea tu certificado e instálala desde ahí.

### Roku

1. En el control: Inicio 3 veces, Arriba 2, Derecha, Izquierda, Derecha, Izquierda, Derecha. Activa el modo de desarrollador y pon una contraseña.
2. En la compu, abre en el navegador la dirección que te mostró el Roku y sube `TeleRetro-roku.zip`.
3. En TeleRetro de la compu, activa Ajustes > Compartir mis videos.

Como control del Roku en el celular sirve la app oficial de Roku.

## Tu celular como control

1. En la tele o la compu: Ajustes > **Usar mi celular como control**.
2. Apunta la cámara del celular al código. Se abre el control en el navegador; no hay que instalar nada.

Los dos aparatos deben estar en el mismo wifi. Puedes cambiar de canal, mover el menú, pausar, adelantar, subir el volumen y escribir lo que quieres buscar. Desde el celular no se puede salir de la app ni del modo niños sin la clave.

## Descargar videos

Desde la app de la compu o en http://localhost:8123. Necesita yt-dlp, ffmpeg y Node instalados; sin yt-dlp no aparece el botón.

- **El video que estás viendo:** abre el menú y presiona "Descargar".
- **Uno que buscaste:** clic derecho en el resultado, o déjalo presionado.
- El avance se ve en Mis videos. Baja uno a la vez, en Full HD y en el formato que abre cualquier Fire TV, con su portada.

Se guardan en tu carpeta de Videos, en `TeleRetro`, un canal por carpeta. Para que caigan directo en la USB, abre el servidor así (cambia `E:` por tu unidad):

    node servidor.js E:\TeleRetro

Las condiciones de YouTube solo permiten descargar por este medio videos tuyos, con licencia Creative Commons o con permiso del creador.

La app de Android no descarga: ahí se ven desde la USB o la memoria.

### Que se guarden solos

En Ajustes, **Guardar videos solos**. Está apagado hasta que lo prendas.

- La app cuenta cuánto ves cada canal de YouTube y elige los cinco que más ves (cinco minutos o más). Si faltan, usa tus favoritos. Ese dato no sale de tu compu.
- De cada uno baja los videos **con más vistas**, de una hora o menos y sin repetir: hasta 10 cada 12 horas, mientras TeleRetro esté abierta.
- **Calidad al descargar:** baja (360p), media (720p) o alta (1080p). También vale para lo que descargas tú.
- **Espacio para los que se guardan solos:** 5, 10, 25 o 50 GB. Al llenarse se renuevan los que tengan más de una semana. Siempre deja 5 GB libres en el disco.
- Lo que tú descargas nunca se borra solo. Si pides descargar uno que ya se había guardado solo, pasa a ser tuyo.

Se ven en Mis videos, junto a lo demás. Para verlos en la tele o el celular sin internet, cópialos a la USB o a la memoria dentro de una carpeta `TeleRetro`.

**Compartir mis videos** (en Ajustes, apagado al principio) deja que las otras teles de tu wifi vean lo descargado y usen tu acceso de Google.

## En el navegador

Con `node servidor.js` abierto, entra a http://localhost:8123.

- **Tus videos:** pestaña Mis videos > "Abrir USB o carpeta". No salen de tu compu, y hay que elegir la carpeta cada vez que abres la página. Lo descargado aparece solo.
- **Anuncios de YouTube:** una página no puede quitarlos; eso lo hace el navegador, por ejemplo Brave, o las apps.
- **Modo niños:** en el navegador cualquiera puede cerrar la pestaña. Para tu sobrino es mejor la app.

## La USB

Formato FAT32 (máximo 4 GB por archivo) y, en el Stick, un cable OTG. En la raíz crea:

    TeleRetro/
      suscripciones.csv     tus canales de YouTube
      Peliculas/            cada carpeta es un canal
      Caricaturas/
      Ninos/                siempre se ve en el modo niños
      Comerciales/          tus anuncios: videos o imágenes

El CSV se queda guardado en la app: después de la primera vez, YouTube ya no necesita la USB.

**Si no aparecen tus videos en Fire OS 8:** Ajustes > Aplicaciones > Administrar aplicaciones instaladas > TeleRetro > Permisos > Almacenamiento > Todos los archivos.
Si aun así no salen, ponlos en `Android/data/mx.teleretro/files/` de la USB; esa carpeta no pide permiso.

## Tus canales

Ya vienen 26 canales puestos. Para tener los tuyos hay dos caminos:

**Con archivo (no necesita crear nada):** takeout.google.com > solo YouTube > solo suscripciones. Copia el CSV a la USB como `suscripciones.csv`, o cárgalo en Ajustes > Cargar suscripciones en la versión web.

**Entrando con Google** (en Ajustes): la app te muestra un código y lo escribes en tu celular. Solo pide permiso de ver tus suscripciones. Google exige que cada app tenga su propio acceso, y ese lo creas tú, gratis, una sola vez:

1. Entra a console.cloud.google.com y crea un proyecto.
2. En la biblioteca de APIs busca **YouTube Data API v3** y habilítala.
3. Configura la pantalla de consentimiento: tipo externo, tu correo, y agrégate como usuario de prueba.
4. Crea un cliente de OAuth de tipo **TVs and Limited Input devices**.
5. Guarda el ID y el secreto en un archivo `acceso-google.js`:

       const ACCESO_GOOGLE = { id: 'TU_ID', secreto: 'TU_SECRETO' };

   - **En la compu:** Ajustes > Cargar acceso de Google, y elige ese archivo.
   - **En Android:** ponlo en `src/main/assets/` y compila tu propio APK. El APK de Releases no trae acceso; ahí tus canales entran con el CSV.

Mientras el proyecto esté en modo de prueba, Google cierra la sesión a los 7 días y hay que escribir otro código. Tus canales se quedan guardados aunque se cierre.
Git ignora `acceso-google.js` y el `TeleRetro.apk` de esta carpeta, que lleva tu acceso adentro. No los compartas.

## El menú

- **Inicio:** tus favoritos, lo que viste hace poco y canales para descubrir.
- **Tele y cine:** canales de México que transmiten en vivo por YouTube, películas completas que sus dueños ponen gratis y, en Android, accesos a las apps que ya tienes (Netflix, Disney+ y demás se abren en su propia app, con tu cuenta).
- **Mis canales:** tus suscripciones por tema, y aparte las hechas con IA. El tema lo pone YouTube, así que alguno puede caer en un lugar raro.
- **Niños:** los canales que ya marcaste y otros recomendados. Aquí se activa el modo niños.
- **Mis videos:** la USB y las descargas.
- **Buscar:** tus canales aparecen mientras escribes; los videos de YouTube, al presionar Buscar. Necesita entrar con Google, que da unas 100 búsquedas al día.
- **Ajustes:** cuenta de Google, modo niños, el recorrido del control y usar el celular como control.

**Favoritos y niños:** ponte sobre un canal y presiona ☰ (en la compu, clic derecho). Los marcados como aptos son los únicos de YouTube que se ven en el modo niños. Ahí no se puede buscar ni descargar.

**Hechos con IA:** se marcan solos cuando el canal o su video más nuevo lo dicen, o cuando el autor se lo declaró a YouTube. Muchos no lo dicen: márcalos con ☰ > Está hecho con IA. Llevan la etiqueta IA y salen hasta el final al cambiar de canal.

**Canales en vivo:** no tienen cortes ni se pueden adelantar. Si uno dice Sin señal, la televisora dejó de transmitir en YouTube. Las listas de IPTV que circulan no se incluyen: mezclan señales oficiales con retransmisiones piratas.

## Control

| Fire TV | Teclado | Qué hace |
|---|---|---|
| Arriba / abajo | Flechas | Cambia de canal |
| Izquierda / derecha | Flechas | Programa anterior / siguiente |
| OK | Enter | Menú |
| Play | Espacio | Pausa tus videos y los que buscaste; los canales van al aire |
| ⏪ y ⏩ | | Salta 30 segundos |
| Menú (☰) | M | Menú; sobre un canal, favorito, apto para niños y hecho con IA; en modo niños pide la clave para salir |
| Volumen | + y - | Sube y baja el volumen |
| Atrás | Esc | Cierra el menú o sale de la app (en modo niños pide la clave) |

Para el modo niños eliges una clave de 4 flechas y la misma sirve para salir. En la versión web también puedes usar 4 números.

Los canales siguen corriendo mientras ves otro, como en la tele. Al apagarla se quedan donde iban.
El botón Inicio siempre sale al menú del Fire TV; ninguna app puede bloquearlo.

## Llenar la USB

Usa MP4 con video H.264, que abre en todos los modelos.

DVD tuyo sin protección anticopia, como los de fiestas o bodas (cambia `D:` y `E:` por tus unidades):

    ffmpeg -f dvdvideo -i D: -vf yadif -c:v libx264 -crf 20 -c:a aac "E:\TeleRetro\Peliculas\Boda.mp4"

Las descargas de YouTube Premium están cifradas y solo abren en la app de YouTube.

## Cambiarla

- Cada cuánto hay corte y cuánto dura: `CADA_CUANTO` y `DURACION_CORTE` en `src/main/assets/tele.js`.
- Colores y tamaños: `src/main/assets/index.html`. Menú: `src/main/assets/menu.js`. Sonidos: `src/main/assets/sonido.js`.
- Canales que ya vienen puestos: `src/main/assets/catalogo.js`.
- Pruebas: `npm test`
- Instaladores de Windows, Mac, Linux, LG y Roku: los arma GitHub al subir una etiqueta, por ejemplo `v1.1.0`. El APK se sube aparte, compilado siempre en la misma compu para que Android acepte las actualizaciones.
- Compilar (necesita el SDK de Android en `ANDROID_HOME`): `gradlew assembleRelease`. El APK queda en `build/outputs/apk/release/`; cópialo aquí como `TeleRetro.apk`.
