#!/bin/sh
# Recreate the release icons with ImageMagick and the macOS Arial Bold font.
set -eu
font=${FONT:-"/System/Library/Fonts/Supplemental/Arial Bold.ttf"}
ink='#1453dc'
magick -size 1024x1024 "xc:$ink" -font "$font" -fill white -gravity center \
  -pointsize 255 -kerning -14 -annotate +0-124 'Minimal' \
  -pointsize 341 -kerning -17 -annotate +0+137 'Web' \
  -strip PNG24:assets/branding/MinimalWeb-1024.png
for size in 16 32 48 128; do
  magick assets/branding/MinimalWeb-1024.png -resize "${size}x${size}" -strip "PNG24:images/MinimalWeb-$size.png"
done
mkdir -p docs/assets
cp images/MinimalWeb-128.png docs/assets/mark.png
