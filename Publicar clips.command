#!/bin/zsh
# Doble clic para convertir tus videos y repartirlos en la landing.
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 tools/publicar_clips.py && open index.html
echo
read "?Presiona Enter para cerrar."
