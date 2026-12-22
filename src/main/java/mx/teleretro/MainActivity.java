package mx.teleretro;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Pantalla única: un VideoView para los archivos de la USB y encima un WebView transparente con la tele (assets/index.html). */
public class MainActivity extends Activity {
    // YouTube exige que el reproductor se identifique con un Referer https del id de la app (si no: error 153).
    private static final String HOST = "mx.teleretro";
    private static final String[] ANUNCIOS = {
        "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com"};
    private static final int MAX_CARPETAS = 5;

    private final Handler reloj = new Handler(Looper.getMainLooper());
    private volatile List<File> archivos = new ArrayList<>();
    private volatile List<ResolveInfo> apps = new ArrayList<>();
    private WebView web;
    private VideoView video;
    private boolean lista;
    private Control control;

    private final BroadcastReceiver usb = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { buscarArchivos(); }
    };

    private final Runnable avisarPosicion = new Runnable() {
        @Override public void run() {
            if (video.isPlaying()) js("if (!corte) pos=" + video.getCurrentPosition() / 1000);
            reloj.postDelayed(this, 1000);
        }
    };

    @Override protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        video = new VideoView(this);
        web = new WebView(this);
        FrameLayout marco = new FrameLayout(this);
        marco.setBackgroundColor(Color.BLACK);
        marco.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        marco.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(marco);

        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Nativo(), "Nativo");
        web.setWebViewClient(new Cliente());
        web.loadUrl("https://" + HOST + "/index.html");

        IntentFilter f = new IntentFilter(Intent.ACTION_MEDIA_MOUNTED);
        f.addAction(Intent.ACTION_MEDIA_EJECT);
        f.addAction(Intent.ACTION_MEDIA_UNMOUNTED);
        f.addDataScheme("file");
        registerReceiver(usb, f);

        if (Build.VERSION.SDK_INT >= 23
            && checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.READ_EXTERNAL_STORAGE}, 1);
        }
    }

    @Override public void onRequestPermissionsResult(int codigo, String[] permisos, int[] r) { buscarArchivos(); }

    @Override protected void onStart() {
        super.onStart();
        reloj.post(avisarPosicion);
        control = new Control(new Celular(), codigo());
        control.abrir();
        if (lista) {
            js("despertar()");
            avisarControl();
            buscarArchivos();
            buscarApps();
        }
    }

    /** Un Fire TV Stick tiene 1 GB de memoria: si le falta para otra app, TeleRetro se cierra. Al volver sigue donde ibas. */
    @Override public void onTrimMemory(int nivel) {
        super.onTrimMemory(nivel);
        if (nivel >= TRIM_MEMORY_BACKGROUND) finish();
    }

    @Override protected void onStop() {
        js("dormir()");
        control.cerrar();
        video.stopPlayback();
        reloj.removeCallbacks(avisarPosicion);
        super.onStop();
    }

    @Override protected void onDestroy() {
        unregisterReceiver(usb);
        web.destroy();
        web = null;
        super.onDestroy();
    }

    /** Todas las teclas del control van a la tele; volumen e inicio los maneja el sistema. */
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        String t = tecla(e.getKeyCode());
        if (t == null) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN) js("tecla('" + t + "'," + (e.getRepeatCount() > 0) + ")");
        return true;
    }

    private static String tecla(int codigo) {
        switch (codigo) {
            case KeyEvent.KEYCODE_DPAD_UP: return "arriba";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "abajo";
            case KeyEvent.KEYCODE_CHANNEL_UP: return "canalmas";
            case KeyEvent.KEYCODE_CHANNEL_DOWN: return "canalmenos";
            case KeyEvent.KEYCODE_DPAD_LEFT: return "izq";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "der";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER: return "ok";
            case KeyEvent.KEYCODE_BACK: return "atras";
            case KeyEvent.KEYCODE_MENU: return "menu";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return "pausa";
            case KeyEvent.KEYCODE_MEDIA_REWIND: return "regresar";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return "adelantar";
            default: return null;
        }
    }

    private void js(String codigo) {
        if (web != null && lista) web.evaluateJavascript(codigo, null);
    }

    // ---- Archivos de la USB y de la memoria interna ----

    private void buscarArchivos() {
        new Thread(() -> {
            List<File> hallados = new ArrayList<>();
            JSONObject biblioteca = new JSONObject();
            try {
                biblioteca.put("files", new JSONArray());
                for (File propia : getExternalFilesDirs(null)) {
                    if (propia == null) continue;
                    // La carpeta propia de la app se lee sin permisos; TeleRetro/ en la raíz es la cómoda.
                    revisar(propia, propia, 0, hallados, biblioteca);
                    int corte = propia.getPath().indexOf("/Android/");
                    if (corte < 0) continue;
                    File raiz = new File(propia.getPath().substring(0, corte), "TeleRetro");
                    revisar(raiz, raiz, 0, hallados, biblioteca);
                }
            } catch (JSONException e) {
                throw new IllegalStateException(e);
            }
            runOnUiThread(() -> {
                archivos = hallados;
                js("biblioteca(" + biblioteca + ")");
            });
        }).start();
    }

    private static void revisar(File base, File dir, int nivel, List<File> hallados, JSONObject biblioteca) throws JSONException {
        File[] hijos = dir.listFiles();
        if (hijos == null || nivel > MAX_CARPETAS) return;
        for (File f : hijos) {
            String nombre = f.getName().toLowerCase(Locale.ROOT);
            if (nombre.startsWith(".")) continue;
            if (f.isDirectory()) {
                revisar(base, f, nivel + 1, hallados, biblioteca);
            } else if (nivel == 0 && (nombre.equals("suscripciones.csv") || nombre.equals("subscriptions.csv"))) {
                biblioteca.put("csv", leer(f));
            } else if (nombre.matches(".*\\.(mp4|m4v|mov|mkv|webm|ts|3gp|jpe?g|png)")) {
                biblioteca.getJSONArray("files").put(new JSONObject()
                    .put("id", hallados.size())
                    .put("ruta", f.getPath().substring(base.getPath().length() + 1)));
                hallados.add(f);
            }
        }
    }

    private static String leer(File f) {
        try (InputStream in = new FileInputStream(f); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toString("UTF-8");
        } catch (IOException e) {
            return ""; // la USB se desconectó a media lectura: se conserva la lista ya guardada
        }
    }

    // ---- Las otras apps de la tele ----

    /** Las que instaló la persona. La lista se manda a la página en vez de ofrecerse en el puente, para que el iframe de YouTube no la vea. */
    private void buscarApps() {
        new Thread(() -> {
            PackageManager pm = getPackageManager();
            List<ResolveInfo> halladas = new ArrayList<>();
            Set<String> vistas = new HashSet<>();
            vistas.add(getPackageName());
            JSONArray nombres = new JSONArray();
            for (String tipo : new String[] {Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
                for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(tipo), 0)) {
                    if ((r.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0 || !vistas.add(r.activityInfo.packageName)) continue;
                    halladas.add(r);
                    nombres.put(r.loadLabel(pm).toString());
                }
            }
            runOnUiThread(() -> {
                apps = halladas;
                js("ponerApps(" + nombres + ")");
            });
        }).start();
    }

    /** El cartel de la app o, si no trae, su icono al centro. */
    private byte[] cartel(ResolveInfo r) {
        PackageManager pm = getPackageManager();
        Drawable d = r.activityInfo.loadBanner(pm);
        boolean ancho = d != null;
        if (!ancho) d = r.loadIcon(pm);
        Bitmap b = Bitmap.createBitmap(320, 180, Bitmap.Config.ARGB_8888);
        if (ancho) d.setBounds(0, 0, 320, 180); else d.setBounds(110, 40, 210, 140);
        d.draw(new Canvas(b));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, out);
        b.recycle();
        return out.toByteArray();
    }

    // ---- El celular como control ----

    /** El mismo código siempre, para no tener que volver a conectar el celular. */
    private String codigo() {
        SharedPreferences ajustes = getSharedPreferences("control", MODE_PRIVATE);
        String codigo = ajustes.getString("codigo", null);
        if (codigo == null) {
            codigo = String.valueOf(100000 + new SecureRandom().nextInt(900000));
            ajustes.edit().putString("codigo", codigo).apply();
        }
        return codigo;
    }

    private void avisarControl() {
        final Control este = control;
        new Thread(() -> {
            String url = este.url();
            if (url != null) runOnUiThread(() -> js("ponerControl('" + url + "','" + codigo() + "')"));
        }).start();
    }

    private class Celular implements Control.Tele {
        @Override public InputStream pagina() throws IOException { return getAssets().open("control.html"); }

        @Override public void orden(String json) {
            JSONObject o;
            try { o = new JSONObject(json); } catch (JSONException e) { return; }
            String t = o.optString("t");
            if (t.equals("volmas") || t.equals("volmenos")) {
                ((AudioManager) getSystemService(AUDIO_SERVICE)).adjustStreamVolume(AudioManager.STREAM_MUSIC,
                    t.equals("volmas") ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
                return;
            }
            // Va como texto y la página lo interpreta: nunca se ejecuta lo que manda el celular.
            runOnUiThread(() -> js("orden(JSON.parse(" + JSONObject.quote(json) + "))"));
        }

        @Override public String estado() {
            String[] r = {"{}"};
            CountDownLatch listo = new CountDownLatch(1);
            runOnUiThread(() -> {
                if (web == null || !lista) { listo.countDown(); return; }
                web.evaluateJavascript("estadoControl()", v -> { if (v != null && !v.equals("null")) r[0] = v; listo.countDown(); });
            });
            try { listo.await(2, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return r[0];
        }
    }

    // ---- Puente con la tele ----

    /** Solo acepta números de la lista ya revisada, nunca rutas: el iframe de YouTube también puede ver este objeto. */
    private class Nativo {
        @JavascriptInterface public void listo() {
            runOnUiThread(() -> { lista = true; avisarControl(); buscarArchivos(); buscarApps(); });
        }

        @JavascriptInterface public void tocar(int id, int segundo) {
            runOnUiThread(() -> {
                if (id < 0 || id >= archivos.size()) { js("archivo('error'," + id + ")"); return; }
                video.setOnPreparedListener(mp -> {
                    int dura = video.getDuration() / 1000;
                    if (dura > 0 && segundo >= dura) { js("archivo('largo'," + id + "," + dura + ")"); return; }
                    if (segundo > 0) video.seekTo(segundo * 1000);
                    video.start();
                    js("archivo('suena'," + id + "," + dura + ")");
                });
                video.setOnCompletionListener(mp -> js("archivo('fin'," + id + ")"));
                video.setOnErrorListener((mp, que, extra) -> { js("archivo('error'," + id + ")"); return true; });
                video.setVideoURI(Uri.fromFile(archivos.get(id)));
            });
        }

        @JavascriptInterface public void callar() { runOnUiThread(() -> video.stopPlayback()); }

        @JavascriptInterface public void pausar(boolean si) {
            runOnUiThread(() -> { if (si) video.pause(); else video.start(); });
        }

        @JavascriptInterface public void saltar(int segundo) {
            runOnUiThread(() -> video.seekTo(Math.max(0, segundo) * 1000));
        }

        @JavascriptInterface public void abrirApp(int n) {
            runOnUiThread(() -> {
                if (n < 0 || n >= apps.size()) return;
                ResolveInfo r = apps.get(n);
                try {
                    startActivity(new Intent(Intent.ACTION_MAIN).setClassName(r.activityInfo.packageName, r.activityInfo.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (ActivityNotFoundException | SecurityException e) {
                    buscarApps(); // la desinstalaron: se vuelve a leer la lista
                }
            });
        }

        @JavascriptInterface public void salir() { runOnUiThread(MainActivity.this::finish); }
    }

    private class Cliente extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return r.isForMainFrame(); // la tele nunca navega a otra página
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String host = r.getUrl().getHost();
            String ruta = r.getUrl().getPath();
            if (host == null || ruta == null) return null;
            if (host.equals(HOST)) return propio(ruta);
            if (ruta.startsWith("/pagead/")) return vacio(204, "Bloqueado");
            for (String a : ANUNCIOS) {
                if (host.equals(a) || host.endsWith("." + a)) return vacio(204, "Bloqueado");
            }
            return null;
        }

        private WebResourceResponse propio(String ruta) {
            try {
                if (ruta.startsWith("/foto/")) {
                    File f = archivos.get(Integer.parseInt(ruta.substring(6)));
                    String tipo = f.getName().toLowerCase(Locale.ROOT).endsWith("png") ? "image/png" : "image/jpeg";
                    return new WebResourceResponse(tipo, null, new FileInputStream(f));
                }
                if (ruta.startsWith("/app/")) return new WebResourceResponse("image/png", null, new ByteArrayInputStream(cartel(apps.get(Integer.parseInt(ruta.substring(5))))));
                String tipo = ruta.endsWith(".js") ? "text/javascript" : ruta.endsWith(".csv") ? "text/csv" : "text/html";
                return new WebResourceResponse(tipo, "utf-8", getAssets().open(ruta.substring(1)));
            } catch (IOException | NumberFormatException | IndexOutOfBoundsException e) {
                return vacio(404, "No existe");
            }
        }

        private WebResourceResponse vacio(int codigo, String motivo) {
            return new WebResourceResponse("text/plain", "utf-8", codigo, motivo, null, new ByteArrayInputStream(new byte[0]));
        }
    }
}
