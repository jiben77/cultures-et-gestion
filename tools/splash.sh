#!/bin/sh
# Génère les écrans de démarrage iPhone (apple-touch-startup-image) à partir de l'icône pleine page.
# Usage (macOS, depuis la racine) : sh tools/splash.sh   — puis copier les balises affichées dans index.html.
set -e
cd "$(dirname "$0")/.."
mkdir -p icons/splash; TMP=$(mktemp -d)/logo.png
# largeur_css hauteur_css densité (portrait)
for d in "320 568 2" "375 667 2" "414 736 3" "375 812 3" "414 896 2" "414 896 3" "390 844 3" "428 926 3" \
         "393 852 3" "430 932 3" "402 874 3" "420 912 3" "440 956 3"; do
  set -- $d; W=$(($1 * $3)); H=$(($2 * $3)); LOGO=$(($W * 30 / 100)); F="icons/splash/splash-${W}x${H}.png"
  sips -s format png -z $LOGO $LOGO icons/icon-maskable-512.png --out "$TMP" >/dev/null
  sips --padToHeightWidth $H $W --padColor 1F4E3D "$TMP" --out "$F" >/dev/null 2>&1
  echo "<link rel=\"apple-touch-startup-image\" href=\"$F\" media=\"(device-width: $1px) and (device-height: $2px) and (-webkit-device-pixel-ratio: $3) and (orientation: portrait)\">"
done
rm -rf "$(dirname "$TMP")"
