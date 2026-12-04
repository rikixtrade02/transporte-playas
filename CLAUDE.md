# Contexto del proyecto — Tu Próxima Aventura (Web Pública)

- **Negocio:** Sitio web oficial de transporte turístico privado desde Guayaquil hacia playas, balnearios, complejos recreacionales y escapadas en Ecuador (unidad principal: furgoneta Shineray KYC V7).
- **Fuente de datos en vivo:** Los destinos, tarifas (normal y feriado) y parámetros del cotizador se obtienen desde Supabase mediante la función pública `tarifas_publicas_turismo`, manteniendo siempre un respaldo estático por si falla la red.
- **Reglas del cotizador y privacidad:**
  - Nunca mostrar al usuario los kilómetros extra de margen (`km_margen`) ni costos internos.
  - Fórmula de ruta libre: `((km_ida * 2) + km_margen) * tarifa_km_total`, redondeando hacia arriba al múltiplo de `$5` cuando `redondeo_5` esté activo.
  - Mostrar la etiqueta `Por feriado` (esquina superior derecha de la tarjeta) y la `tarifa_feriado` únicamente cuando la fecha del viaje elegida esté en `fechas_feriado`, `recargo_feriado_habilitado` esté activo y `recargo_feriado > 0`. Sin fecha elegida se muestran las tarifas normales.
  - El mensaje del cotizador lo lee el bot de WhatsApp: conservar las etiquetas `Destino:`, `Kilómetros solo de ida:`, `Cantidad de personas:`, `Fecha del viaje:` y `Tarifa estimada: $`.
  - En el cotizador libre, una fecha de feriado suma `recargo_feriado_km_pct` (respaldo `15`) sobre la tarifa base y se redondea igual que ella.
  - Los días de `fechas_ocupadas_publicas` (todas las unidades ocupadas) se muestran tachados en gris y no se pueden elegir. La fecha y el grupo son los mismos arriba y en el cotizador.
  - Mensajes de WhatsApp cortos, un dato por línea y sin aclaraciones entre paréntesis.
  - Los calendarios son popovers flotantes: abrirlos no debe desplazar el contenido de la página.
- **Convenciones:** Idioma español, diseño responsive adaptado a móvil y escritorio, y botones de acción dirigidos a WhatsApp con mensajes prellenados.
- **Publicación:** Al finalizar cualquier modificación probada, ejecuta `git add`, `git commit` y `git push` si esta carpeta tiene su propio repositorio remoto configurado.
