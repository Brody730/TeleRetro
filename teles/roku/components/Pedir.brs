sub init()
    m.top.functionName = "pedir"
end sub

sub pedir()
    base = "http://" + m.top.compu + ":8123/descargas"
    puerto = CreateObject("roMessagePort")
    q = CreateObject("roUrlTransfer")
    q.SetMessagePort(puerto)
    q.SetUrl(base)
    if not q.AsyncGetToString() then
        m.top.error = "Esa dirección no sirve. Escribe algo como 192.168.1.38"
        return
    end if
    r = wait(8000, puerto)
    if r = invalid or r.GetResponseCode() < 0 then
        q.AsyncCancel()
        m.top.error = "No encuentro la compu. Abre TeleRetro ahí y revisa que las dos estén en el mismo wifi."
        return
    end if
    if r.GetResponseCode() <> 200 then
        m.top.error = "En la compu, abre TeleRetro y activa Ajustes, Compartir mis videos."
        return
    end if
    datos = ParseJson(r.GetString())
    canales = []
    porNombre = {}
    if datos <> invalid and datos.files <> invalid then
        for each ruta in datos.files
            punto = ruta.Split(".")
            formato = LCase(punto[punto.Count() - 1])
            ' Roku no abre WebM; las imágenes son portadas.
            if formato = "mp4" or formato = "m4v" or formato = "mkv" then
                partes = ruta.Split("/")
                nombre = "Mis videos"
                if partes.Count() > 1 then nombre = partes[0]
                if porNombre[nombre] = invalid then
                    porNombre[nombre] = { nombre: nombre, videos: [], va: 0, t: 0 }
                    canales.Push(porNombre[nombre])
                end if
                segura = ""
                for each p in partes
                    segura = segura + "/" + p.EncodeUriComponent()
                end for
                archivo = partes[partes.Count() - 1]
                if formato = "m4v" then formato = "mp4"
                porNombre[nombre].videos.Push({ titulo: Left(archivo, Len(archivo) - 4), url: base + segura, formato: formato })
            end if
        end for
    end if
    if canales.Count() = 0 then
        m.top.error = "La compu todavía no tiene videos descargados."
        return
    end if
    m.top.canales = canales
end sub
