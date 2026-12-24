#!/usr/bin/env bash
# Versions pour la landing, à partir des rendus finaux : bash video/web.sh
# MP4 (H.264, lu partout) et image d'attente. Sans son : la page les lit en silence.
cd "$(dirname "$0")" && mkdir -p ../public/video
for v in android iphone; do
  ffmpeg -loglevel error -y -i renders/$v.mp4 -an -vf "scale=1600:-2:flags=lanczos" -c:v libx264 -preset slow -crf 24 -profile:v high -pix_fmt yuv420p -g 60 -movflags +faststart ../public/video/$v.mp4
  ffmpeg -loglevel error -y -ss 1.9 -i renders/$v.mp4 -frames:v 1 -vf "scale=1600:-2" -c:v libwebp -quality 82 ../public/video/$v.webp
done
ls -la ../public/video
