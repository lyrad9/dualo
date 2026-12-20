#!/usr/bin/bash
# Gathers UxPlay (GPL-3.0, github.com/FDH2/UxPlay) and the part of GStreamer it needs into
# desktop/src-tauri/uxplay/, so the Dualo installer ships a working AirPlay receiver.
# Run inside MSYS2 UCRT64 after building UxPlay (see README, "AirPlay").
set -e
UCRT=/ucrt64
OUT="$(cd "$(dirname "$0")/.." && pwd)/src-tauri/uxplay"
rm -rf "$OUT"
mkdir -p "$OUT/bin" "$OUT/lib/gstreamer-1.0" "$OUT/libexec/gstreamer-1.0"

# Plugins used by UxPlay's pipelines (mirroring sent on with -vrtp, sound played on the PC).
PLUGINS="coreelements app typefindfunctions playback videoparsersbad rtp rtpmanager udp libav
audioconvert audioresample volume level autodetect wasapi wasapi2 directsound videoconvertscale d3d11 isomp4"

cp "$UCRT/bin/uxplay.exe" "$OUT/bin/"
cp "$UCRT/libexec/gstreamer-1.0/gst-plugin-scanner.exe" "$OUT/libexec/gstreamer-1.0/"
for p in $PLUGINS; do
  f="$UCRT/lib/gstreamer-1.0/libgst$p.dll"
  [ -f "$f" ] && cp "$f" "$OUT/lib/gstreamer-1.0/" || echo "absent : $p"
done

# Every DLL those need, found by ldd, copied next to uxplay.exe (skip Windows' own).
deps() { ldd "$1" 2>/dev/null | awk '{print $3}' | grep -i "^$UCRT/bin/" || true; }
todo=$(ls "$OUT/bin/uxplay.exe" "$OUT/libexec/gstreamer-1.0/"*.exe "$OUT/lib/gstreamer-1.0/"*.dll)
for f in $todo; do
  for d in $(deps "$f"); do
    b=$(basename "$d")
    [ -f "$OUT/bin/$b" ] || cp "$d" "$OUT/bin/"
  done
done

# The licence (GPL-3.0) and where to get the source: UxPlay stays a separate program.
cp /d/msys2-telechargement/UxPlay/LICENSE "$OUT/LICENSE-UxPlay.txt" 2>/dev/null || true
cat > "$OUT/README.txt" <<'TXT'
Récepteur AirPlay de Dualo : UxPlay (https://github.com/FDH2/UxPlay), logiciel libre sous licence GPL-3.0,
avec une partie de GStreamer (LGPL). Programme séparé lancé par Dualo. Le code source est disponible aux
adresses ci-dessus ; les bibliothèques viennent de MSYS2 (https://packages.msys2.org).
TXT
du -sh "$OUT"
ls "$OUT/bin" | wc -l
