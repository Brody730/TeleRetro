' TeleRetro para Roku: Roku no permite YouTube en apps de otros, así que aquí se ven los videos que comparte tu compu.
' Arriba y abajo cambian de canal, izquierda y derecha de programa, Play pausa, OK enseña la ficha y * cambia de compu.
sub init()
    for each id in ["video", "corte", "hora", "volvemos", "ficha", "nombre", "titulo", "aviso", "segundo", "guarda"]
        m[id] = m.top.findNode(id)
    end for
    m.DURACION_CORTE = 30
    m.canales = []
    m.canal = 0
    m.queda = 0
    m.video.observeField("state", "alCambiarVideo")
    m.segundo.observeField("fire", "alSegundo")
    m.guarda.observeField("fire", "alGuardar")
    m.registro = CreateObject("roRegistrySection", "teleretro")
    m.top.setFocus(true)
    if m.registro.Exists("compu") then conectar(m.registro.Read("compu")) else preguntar("")
end sub

' ---- La compu ----

sub preguntar(ayuda as string)
    d = CreateObject("roSGNode", "StandardKeyboardDialog")
    d.title = "Dirección de tu compu"
    mensaje = ["Es la que sale en TeleRetro: Ajustes, Usar mi celular como control. Solo los números, por ejemplo 192.168.1.38"]
    if ayuda <> "" then mensaje.Unshift(ayuda)
    d.message = mensaje
    if m.registro.Exists("compu") then d.text = m.registro.Read("compu")
    d.buttons = ["Conectar"]
    d.observeField("buttonSelected", "alContestar")
    d.observeField("wasClosed", "alCerrar")
    m.top.dialog = d
end sub

sub alContestar()
    texto = m.top.dialog.text.Trim()
    m.top.dialog.close = true
    if texto <> "" then conectar(texto)
end sub

sub alCerrar()
    m.top.setFocus(true)
end sub

sub conectar(compu as string)
    m.compu = compu
    m.aviso.text = "Buscando tu compu…"
    m.pedir = CreateObject("roSGNode", "Pedir")
    m.pedir.compu = compu
    m.pedir.observeField("canales", "alLlegar")
    m.pedir.observeField("error", "alFallar")
    m.pedir.control = "RUN"
end sub

sub alFallar()
    m.aviso.text = ""
    preguntar(m.pedir.error)
end sub

sub alLlegar()
    m.registro.Write("compu", m.compu)
    m.registro.Flush()
    m.aviso.text = ""
    m.canales = m.pedir.canales
    m.canal = 0
    poner()
end sub

' ---- La tele ----

sub poner()
    c = m.canales[m.canal]
    v = c.videos[c.va]
    m.segundo.control = "stop"
    m.corte.visible = false
    contenido = CreateObject("roSGNode", "ContentNode")
    contenido.url = v.url
    contenido.streamFormat = v.formato
    contenido.title = v.titulo
    if c.t > 0 then contenido.playStart = c.t
    m.video.content = contenido
    m.video.control = "play"
    ficha()
end sub

sub ficha()
    c = m.canales[m.canal]
    m.nombre.text = c.nombre
    m.titulo.text = c.videos[c.va].titulo
    m.ficha.visible = true
    m.guarda.control = "start"
end sub

sub alGuardar()
    m.ficha.visible = false
end sub

sub cambiarCanal(paso as integer)
    c = m.canales[m.canal]
    if not m.corte.visible then c.t = Int(m.video.position)
    m.canal = (m.canal + paso + m.canales.Count()) mod m.canales.Count()
    poner()
end sub

sub cambiarPrograma(paso as integer)
    c = m.canales[m.canal]
    c.va = (c.va + paso + c.videos.Count()) mod c.videos.Count()
    c.t = 0
    poner()
end sub

sub alCambiarVideo()
    if m.video.state = "finished" then
        cortar(m.DURACION_CORTE, "Regresamos en ")
    else if m.video.state = "error" then
        cortar(5, "Este video no abre en Roku. Sigue otro en ")
    end if
end sub

sub cortar(segundos as integer, texto as string)
    m.queda = segundos
    m.texto = texto
    m.ficha.visible = false
    m.corte.visible = true
    pintarCorte()
    m.segundo.control = "start"
end sub

sub alSegundo()
    m.queda = m.queda - 1
    if m.queda <= 0 then cambiarPrograma(1) else pintarCorte()
end sub

sub pintarCorte()
    ahora = CreateObject("roDateTime")
    ahora.ToLocalTime()
    minutos = ahora.GetMinutes().ToStr()
    if Len(minutos) = 1 then minutos = "0" + minutos
    horas = ahora.GetHours() mod 12
    if horas = 0 then horas = 12
    m.hora.text = horas.ToStr() + ":" + minutos
    m.volvemos.text = m.texto + m.queda.ToStr() + " segundos"
end sub

function onKeyEvent(tecla as string, presionada as boolean) as boolean
    if not presionada or tecla = "back" then return false
    if tecla = "options" then
        preguntar("")
        return true
    end if
    if m.canales.Count() = 0 then return false
    if tecla = "up" then
        cambiarCanal(1)
    else if tecla = "down" then
        cambiarCanal(-1)
    else if tecla = "right" or tecla = "fastforward" then
        cambiarPrograma(1)
    else if tecla = "left" or tecla = "rewind" then
        cambiarPrograma(-1)
    else if m.corte.visible then
        return false
    else if tecla = "play" then
        if m.video.state = "paused" then m.video.control = "resume" else m.video.control = "pause"
        ficha()
    else if tecla = "OK" then
        ficha()
    else
        return false
    end if
    return true
end function
