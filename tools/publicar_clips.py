#!/usr/bin/env python3
"""Convierte los videos de clips/originales a versiones web y los reparte en la landing.

La carpeta donde está cada video decide en qué sección aparece.
Los videos sueltos en clips/originales se reparten solos según su forma.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "clips" / "originales"
OUT = ROOT / "clips" / "web"
MANIFEST = ROOT / "assets" / "js" / "clips.js"
SECTIONS = {
    "1-portada": "portada",
    "2-shows": "shows",
    "3-giras": "giras",
    "4-verticales": "verticales",
    "5-otros": "otros",
}
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm", ".mts"}
MAX_SECONDS = 180      # duración máxima de cada clip en la web
PORTADA_SECONDS = 20   # el video de portada va en bucle y sin sonido


def slug(text):
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-") or "clip"


def probe(path):
    """Devuelve (ancho, alto) tal como se ve el video, contando la rotación del celular."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_streams", "-of", "json", str(path)],
        capture_output=True, text=True, check=True).stdout
    stream = json.loads(out)["streams"][0]
    width, height = stream["width"], stream["height"]
    rotation = 0
    for data in stream.get("side_data_list", []):
        rotation = data.get("rotation", rotation)
    if abs(int(rotation)) % 180 == 90:
        width, height = height, width
    return width, height


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def convert(src, name, hero, vertical):
    video, poster = OUT / f"{name}.mp4", OUT / f"{name}.jpg"
    newest = src.stat().st_mtime
    if not (video.exists() and poster.exists() and video.stat().st_mtime >= newest):
        print(f"  convirtiendo {src.name} ...", flush=True)
        width = 720 if vertical else (1600 if hero else 1280)
        audio = ["-an"] if hero else ["-c:a", "aac", "-b:a", "112k"]
        tmp = OUT / f"{name}.parcial.mp4"
        ffmpeg("-i", str(src), "-t", str(PORTADA_SECONDS if hero else MAX_SECONDS),
               "-map", "0:v:0", *([] if hero else ["-map", "0:a:0?"]),
               "-vf", f"scale='min({width},iw)':-2,format=yuv420p",
               "-c:v", "libx264", "-preset", "medium", "-crf", "24",
               "-maxrate", "2000k", "-bufsize", "4000k",
               *audio, "-movflags", "+faststart", "-map_metadata", "-1", str(tmp))
        tmp.replace(video)
        ffmpeg("-i", str(video), "-vf", "thumbnail=90", "-frames:v", "1", "-q:v", "4", str(poster))
        # Algunos originales traen fecha adelantada; sin esto se convertirían en cada publicación.
        for output in (video, poster):
            stamp = max(newest, output.stat().st_mtime)
            os.utime(output, (stamp, stamp))
    return video, poster


def title_parts(stem):
    """'Artista - Ciudad' se muestra como título y subtítulo."""
    stem = re.sub(r"^\d{2} ", "", stem)  # "01 " al inicio solo sirve para ordenar
    title, _, subtitle = stem.replace("_", " ").partition(" - ")
    return title.strip(), subtitle.strip()


def main():
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            sys.exit(f"Falta {tool} en esta computadora.")
    OUT.mkdir(parents=True, exist_ok=True)
    sources = sorted(p for p in SRC.rglob("*")
                     if p.is_file() and p.suffix.lower() in VIDEO_EXT and not p.name.startswith("."))
    if not sources:
        # Sin originales no se toca nada: así no se borra lo publicado desde otra computadora.
        print("No hay videos en clips/originales. No se cambió nada.")
        return

    sections = {key: [] for key in SECTIONS.values()}
    keep, failed, loose = set(), [], []

    def add(path, section):
        width, height = probe(path)
        hero = section == "portada"
        digest = hashlib.sha1(str(path.relative_to(SRC)).encode()).hexdigest()[:6]
        name = f"{slug(path.stem)}-{digest}" + ("-portada" if hero else "")
        video, poster = convert(path, name, hero, height > width)
        keep.update({video.name, poster.name})
        title, subtitle = title_parts(path.stem)
        sections[section].append({
            "title": title, "subtitle": subtitle, "vertical": height > width,
            "video": f"clips/web/{video.name}", "poster": f"clips/web/{poster.name}",
        })

    for path in sources:
        folder = path.relative_to(SRC).parts[0]
        if folder not in SECTIONS:
            loose.append(path)
            continue
        try:
            add(path, SECTIONS[folder])
        except (subprocess.CalledProcessError, KeyError, IndexError):
            failed.append(path.name)

    for path in loose:
        try:
            width, height = probe(path)
            if height > width:
                add(path, "verticales")
            elif not sections["portada"]:
                add(path, "portada")
                add(path, "shows")
            else:
                add(path, "shows")
        except (subprocess.CalledProcessError, KeyError, IndexError):
            failed.append(path.name)

    if not failed:
        for old in OUT.iterdir():
            if old.suffix in {".mp4", ".jpg"} and old.name not in keep:
                old.unlink()

    MANIFEST.write_text(
        "// Generado por tools/publicar_clips.py. No editar a mano.\n"
        f"window.VF_CLIPS = {json.dumps(sections, ensure_ascii=False, indent=2)};\n",
        encoding="utf-8")

    total = sum(f.stat().st_size for f in OUT.iterdir() if f.is_file()) / 1e6
    print("\nListo:")
    for key, items in sections.items():
        print(f"  {key}: {len(items)}")
    print(f"  peso de la carpeta web: {total:.0f} MB")
    if total > 700:
        print("  Aviso: GitHub recomienda no pasar de 1 GB. Conviene mover los videos a Cloudinary o Vimeo.")
    if failed:
        print("\nNo se pudieron convertir: " + ", ".join(failed))


if __name__ == "__main__":
    main()
