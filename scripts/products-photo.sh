#!/usr/bin/env bash
# Downloads photos you picked, crops them square and saves them as frontend/public/products/<id>.webp
# Usage: edit the URLS below, then run from the repo root:  bash scripts/fetch-product-photos.sh
# Needs: curl, ImageMagick (Arch/EndeavourOS: sudo pacman -S imagemagick)
set -euo pipefail

if command -v magick >/dev/null 2>&1; then IM=magick
elif command -v convert >/dev/null 2>&1; then IM=convert
else echo "ImageMagick not found. Install it: sudo pacman -S imagemagick" >&2; exit 1; fi

OUT="frontend/public/products"
mkdir -p "$OUT"

# id|image URL (direct link to the image file, e.g. an Unsplash "images.unsplash.com/..." link)
URLS=(
  "1|https://images.unsplash.com/photo-1651352297932-fff469e8a994?fm=jpg&q=80&w=1600&fit=crop"
  "2|https://images.pexels.com/photos/2419170/pexels-photo-2419170.jpeg?auto=compress&cs=tinysrgb&w=1600"
  "3|https://images.pexels.com/photos/216372/pexels-photo-216372.jpeg?auto=compress&cs=tinysrgb&w=1600"
  "4|https://images.pexels.com/photos/6645832/pexels-photo-6645832.jpeg?auto=compress&cs=tinysrgb&w=1600"
  "5|https://images.unsplash.com/photo-1641315317344-2da632249669?fm=jpg&q=80&w=1600&fit=crop"
  "6|https://images.unsplash.com/photo-1648943220992-2d3e229c76cd?fm=jpg&q=80&w=1600&fit=crop"
  "7|https://images.unsplash.com/photo-1633416071659-a138916b47ad?fm=jpg&q=80&w=1600&fit=crop"
  "8|https://images.unsplash.com/photo-1760768550727-00f5e02feb72?fm=jpg&q=80&w=1600&fit=crop"
)

for row in "${URLS[@]}"; do
  id="${row%%|*}"; url="${row#*|}"
  if [[ "$url" == PASTE_* ]]; then echo "skip $id (no URL yet)"; continue; fi
  tmp="$(mktemp)"
  if ! curl -fsSL -A "Mozilla/5.0" "$url" -o "$tmp"; then
    echo "FAILED $id: could not download $url (download it in your browser and save it as $OUT/$id.webp)"
    rm -f "$tmp"; continue
  fi
  "$IM" "$tmp" -auto-orient -resize 800x800^ -gravity center -extent 800x800 -strip -quality 82 "$OUT/$id.webp"
  rm -f "$tmp"
  echo "saved $OUT/$id.webp ($(du -h "$OUT/$id.webp" | cut -f1))"
done