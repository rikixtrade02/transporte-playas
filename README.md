# Tu Próxima Aventura · Landing

## Uso
    npm install
    npm run dev      # desarrollo
    npm run build    # compila a /dist

## Vercel
Importa el repositorio: framework Vite, build `npm run build`, salida `dist`. GitHub Pages en subruta: cambia `base` en `vite.config.js`.

## Personalizar
- **WhatsApp:** `whatsappNumber` en `src/config.js` (`593` + móvil sin el 0, 12 dígitos). Mientras sea el placeholder, los enlaces quedan desactivados y se muestra un aviso.
- **Imágenes:** coloca WebP en `public/images/` con los nombres de `src/config.js` (hero, 5 playas, 3 de la furgoneta). Si faltan, se ven placeholders.
- **Tarifas y cotizador:** se leen en vivo de Supabase (RPC `tarifas_publicas_turismo`). La descripción, la foto (enlace `https`) y el precio regular también vienen del panel. `src/config.js` guarda la conexión, el respaldo si falla la red y las fotos y textos locales por `slug`.
- **Nombre y horarios:** en `src/config.js`.

## Antes de publicar
Número real, fotos reales (con licencia), probar los enlaces de WhatsApp, correr Lighthouse, añadir `canonical`/`sitemap` cuando exista el dominio.
