sub Main()
    pantalla = CreateObject("roSGScreen")
    puerto = CreateObject("roMessagePort")
    pantalla.setMessagePort(puerto)
    pantalla.CreateScene("Tele")
    pantalla.show()
    while true
        m = wait(0, puerto)
        if type(m) = "roSGScreenEvent" and m.isScreenClosed() then return
    end while
end sub
