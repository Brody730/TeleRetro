package mx.teleretro;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Control remoto: la tele sirve control.html en el wifi y recibe lo que se presiona en el celular. Hace lo mismo que control.js
 * en la compu. No usa nada de Android, para poder probarlo en la compu (prueba/ProbarControl.java).
 */
class Control {
    interface Tele {
        InputStream pagina() throws IOException;
        void orden(String json);
        String estado();
    }

    static final int PUERTO = 8123;
    private static final int MAX_CABECERA = 8192, MAX_CUERPO = 2000, MAX_CODIGOS = 10;

    private final Tele tele;
    private final String codigo;
    private final ExecutorService hilos = Executors.newFixedThreadPool(4);
    private final Map<InetAddress, Set<String>> curiosos = new HashMap<>(); // códigos equivocados de cada aparato en el último minuto
    private long minuto;
    private volatile ServerSocket puerta;
    private volatile boolean cerrado;

    Control(Tele tele, String codigo) {
        this.tele = tele;
        this.codigo = codigo;
    }

    void abrir() {
        new Thread(() -> {
            try (ServerSocket s = new ServerSocket(PUERTO)) {
                puerta = s;
                while (!cerrado) {
                    Socket c = s.accept();
                    hilos.execute(() -> atender(c));
                }
            } catch (IOException | RuntimeException e) {
                // Puerto ocupado o app cerrada: la tele sigue sirviendo, solo que sin celular.
            }
        }).start();
    }

    void cerrar() {
        cerrado = true;
        hilos.shutdown();
        ServerSocket s = puerta;
        if (s != null) new Thread(() -> { try { s.close(); } catch (IOException e) { /* ya estaba cerrada */ } }).start();
    }

    /** Dirección para el celular, o null si no hay wifi ni cable. */
    String url() {
        try {
            String otra = null;
            for (NetworkInterface red : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!red.isUp() || red.isLoopback()) continue;
                for (InetAddress d : Collections.list(red.getInetAddresses())) {
                    if (!(d instanceof Inet4Address) || !d.isSiteLocalAddress()) continue;
                    String url = "http://" + d.getHostAddress() + ":" + PUERTO + "/control";
                    if (red.getName().matches("(wlan|eth).*")) return url;
                    otra = url;
                }
            }
            return otra;
        } catch (IOException | NullPointerException e) { // sin ninguna red, algunos Android devuelven null
            return null;
        }
    }

    private void atender(Socket c) {
        try (Socket s = c) {
            s.setSoTimeout(5000);
            InputStream in = s.getInputStream();
            String cabecera = cabecera(in);
            String[] renglones = cabecera.split("\r\n"), pedido = renglones[0].split(" ");
            if (pedido.length < 2) { responder(s, "400 Bad Request", null, null); return; }
            String host = "", origen = "";
            int largo = 0;
            for (String r : renglones) {
                int dos = r.indexOf(':');
                if (dos < 0) continue;
                String nombre = r.substring(0, dos).trim(), valor = r.substring(dos + 1).trim();
                if (nombre.equalsIgnoreCase("Host")) host = valor;
                else if (nombre.equalsIgnoreCase("Origin")) origen = valor;
                else if (nombre.equalsIgnoreCase("Content-Length")) largo = Integer.parseInt(valor);
            }
            boolean post = pedido[0].equals("POST");
            String ruta = pedido[1].split("\\?")[0];
            if (ruta.equals("/") || ruta.equals("/control")) { responder(s, "200 OK", "text/html; charset=utf-8", todo(tele.pagina())); return; }
            // Solo por dirección directa y desde su propia página: otro sitio abierto en el celular no puede mandar teclas.
            if (!host.matches("[\\d.]+:\\d+") || !(origen.isEmpty() || origen.equals("http://" + host))) { responder(s, "403 Forbidden", null, null); return; }
            int c0 = pedido[1].indexOf("?c=");
            String dado = c0 < 0 ? "" : pedido[1].substring(c0 + 3);
            if (!dado.matches("\\d{6}")) { responder(s, "400 Bad Request", null, null); return; }
            int va = revisar(s.getInetAddress(), dado);
            if (va != 200) { responder(s, va + " No", null, null); return; }
            if (ruta.equals("/control/estado") && !post) {
                responder(s, "200 OK", "application/json; charset=utf-8", tele.estado().getBytes("UTF-8"));
            } else if (ruta.equals("/control/orden") && post && largo > 0 && largo <= MAX_CUERPO) {
                byte[] b = new byte[largo];
                for (int n = 0, leido; n < largo; n += leido) if ((leido = in.read(b, n, largo - n)) < 0) return;
                tele.orden(new String(b, "UTF-8"));
                responder(s, "204 No Content", null, null);
            } else {
                responder(s, "404 Not Found", null, null);
            }
        } catch (IOException | RuntimeException e) {
            // El celular se desconectó a media petición o mandó algo que no se entiende.
        }
    }

    /** 200 si es el código, 404 si no, 429 si ese aparato ya probó demasiados. */
    private synchronized int revisar(InetAddress quien, String dado) {
        if (System.currentTimeMillis() - minuto > 60000) { minuto = System.currentTimeMillis(); curiosos.clear(); }
        Set<String> malos = curiosos.get(quien);
        if (malos != null && malos.size() >= MAX_CODIGOS) return 429;
        if (dado.equals(codigo)) return 200;
        if (malos == null) curiosos.put(quien, malos = new HashSet<>());
        malos.add(dado);
        return 404;
    }

    private static String cabecera(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int fin = 0, x; fin < 4; ) {
            if ((x = in.read()) < 0 || b.size() > MAX_CABECERA) throw new IOException("Petición incompleta");
            b.write(x);
            fin = x == (fin % 2 == 0 ? '\r' : '\n') ? fin + 1 : x == '\r' ? 1 : 0;
        }
        return b.toString("UTF-8");
    }

    private static byte[] todo(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] parte = new byte[8192];
            for (int n; (n = i.read(parte)) > 0; ) b.write(parte, 0, n);
            return b.toByteArray();
        }
    }

    private static void responder(Socket s, String que, String tipo, byte[] cuerpo) throws IOException {
        OutputStream out = s.getOutputStream();
        out.write(("HTTP/1.1 " + que + "\r\nConnection: close\r\nCache-Control: no-store\r\n" + (tipo == null ? "" : "Content-Type: " + tipo + "\r\n")
            + "Content-Length: " + (cuerpo == null ? 0 : cuerpo.length) + "\r\n\r\n").getBytes("UTF-8"));
        if (cuerpo != null) out.write(cuerpo);
        out.flush();
    }
}
