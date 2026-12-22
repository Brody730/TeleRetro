package mx.teleretro;

import java.io.FileInputStream;
import java.io.InputStream;

/** Levanta el control de Android en la compu para que prueba/control.js lo revise igual que al de la compu. */
public class ProbarControl {
    public static void main(String[] a) throws Exception {
        String[] ultima = {"{}"};
        Control c = new Control(new Control.Tele() {
            @Override public InputStream pagina() throws java.io.IOException { return new FileInputStream("src/main/assets/control.html"); }
            @Override public void orden(String json) { ultima[0] = json; }
            @Override public String estado() { return ultima[0]; }
        }, "123456");
        c.abrir();
        Thread.sleep(500);
        System.out.println(c.url());
        System.in.read(); // hasta que la prueba lo cierre
        c.cerrar();
    }
}
