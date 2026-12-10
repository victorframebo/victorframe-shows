# Victor Frame: shows y giras

Landing para que cantantes y grupos registren sus shows y giras. HTML, CSS y JavaScript sin dependencias.

## Agregar videos
1. Copia los videos a `clips/originales/` (la carpeta define la sección; ver `LEEME.txt`).
2. Doble clic en `Publicar clips.command`.
3. Sube los cambios: `git add -A && git commit -m "Nuevos clips" && git push`.

Requiere `ffmpeg` y `python3`. Los originales no se suben a GitHub.

La portada admite video horizontal o vertical.

## Cambiar contacto
Edita `assets/js/config.js`. El formulario abre WhatsApp con el registro escrito; no guarda una base de datos
salvo que se configure `formEndpoint`.

## Estado
Publicada con GitHub Pages: https://victorframebo.github.io/victorframe-shows/
