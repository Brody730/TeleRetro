#!/usr/bin/env bash
# Con un emulador prendido: instala el APK, lo abre, lo maneja con el control remoto y reproduce un video de la memoria.
set -euo pipefail
mkdir -p capturas
foto() { adb exec-out screencap -p > "capturas/$1.png"; }
tele() { curl -sf --max-time 10 "http://127.0.0.1:9123/control$1" "${@:2}"; }

adb root; adb wait-for-device
adb install -r build/outputs/apk/release/TeleRetro-release.apk
adb shell pm grant mx.teleretro android.permission.READ_EXTERNAL_STORAGE
adb shell appops set mx.teleretro MANAGE_EXTERNAL_STORAGE allow || true
ffmpeg -v error -f lavfi -i testsrc2=s=1280x720:r=30:d=60 -f lavfi -i sine=440:d=60 -c:v libx264 -pix_fmt yuv420p -c:a aac -y prueba.mp4
adb shell mkdir -p /sdcard/TeleRetro/Peliculas
adb push prueba.mp4 /sdcard/TeleRetro/Peliculas/Prueba.mp4
adb logcat -c
adb shell am start -W -n mx.teleretro/.MainActivity
sleep 25
foto 1-abierta
adb forward tcp:9123 tcp:8123
codigo=$(adb shell cat /data/data/mx.teleretro/shared_prefs/control.xml | grep -oE '[0-9]{6}' | head -1)
tele '' | grep -q 'Control de TeleRetro'
tele "/estado?c=$codigo" | tee capturas/estado-1.txt
grep -q '"nombre":"Peliculas"' capturas/estado-1.txt
# El emulador dibuja sin tarjeta gráfica: una pantalla nueva puede tardar 10 segundos.
tele "/orden?c=$codigo" -d '{"t":"atras"}'; sleep 5 # cierra el recorrido de la primera vez, que se queda con las teclas
tele "/orden?c=$codigo" -d '{"t":"lista"}'; sleep 14; foto 2-menu
tele "/orden?c=$codigo" -d '{"t":"lista"}'; sleep 3
tele "/orden?c=$codigo" -d '{"t":"arriba"}'; sleep 25; foto 3-youtube
tele "/estado?c=$codigo" | tee capturas/estado-2.txt
if grep -q '"nombre":"Peliculas"' capturas/estado-2.txt; then echo 'No cambió de canal'; exit 1; fi
adb logcat -d > capturas/registro.txt
adb shell pidof mx.teleretro
if grep -E 'FATAL EXCEPTION|Uncaught .*mx\.teleretro' capturas/registro.txt; then exit 1; fi
