#!/bin/bash
# Builds UxPlay (GPL-3.0, github.com/FDH2/UxPlay), the AirPlay receiver, into src-tauri/uxplay/.
# - macOS: with the part of GStreamer it needs, taken from the official package.
# - Linux: alone; it uses the system's GStreamer (see tauri.linux.conf.json, "recommends").
# Run by prepare.mjs when src-tauri/uxplay/bin/uxplay is missing.
set -euo pipefail
UXPLAY=fbd040e70e754e01fa7e6df810fecd08b6484ada
PLIST=2.6.0
PLIST_SHA256=67be9ee3169366589c92dc7c22809b90f51911dd9de22520c39c9a64fb047c9c
GST=1.28.10
GST_SHA256=aefcfc170d13fdefc88823bfd0705da5e6cf7d9e99fd4c6f97145777aa3a67b9
GST_DEVEL_SHA256=1ba986f922cf2c939b4cf43492f683cb787c4aa8ef52b43b6239c6f6dc5c6a40

tauri="$(cd "$(dirname "$0")/../src-tauri" && pwd)"
work="$(mktemp -d)"
out="$tauri/uxplay"
mkdir -p "$out/bin"

git init -q "$work/src"
git -C "$work/src" fetch -q --depth 1 https://github.com/FDH2/UxPlay.git "$UXPLAY"
git -C "$work/src" checkout -q FETCH_HEAD
cp "$work/src/LICENSE" "$out/LICENSE-UxPlay.txt"

if [ "$(uname)" = Linux ]; then
  # libplist changed its name between distributions: it is put inside the program.
  curl -fsSL --retry 3 "https://github.com/libimobiledevice/libplist/releases/download/$PLIST/libplist-$PLIST.tar.bz2" -o "$work/plist.tar.bz2"
  echo "$PLIST_SHA256  $work/plist.tar.bz2" | sha256sum -c -
  tar -xjf "$work/plist.tar.bz2" -C "$work"
  (cd "$work/libplist-$PLIST" && ./configure -q --prefix="$work/plist" --disable-shared --enable-static --with-pic --without-cython && make -s -j"$(nproc)" && make -s install) > "$work/plist.log" 2>&1 || { tail -40 "$work/plist.log" >&2; exit 1; }
  export PKG_CONFIG_PATH="$work/plist/lib/pkgconfig"
  cmake -S "$work/src" -B "$work/build" -DCMAKE_BUILD_TYPE=Release -DNO_MARCH_NATIVE=ON -DNO_X11_DEPS=ON -DLIBPLIST="$work/plist/lib/libplist-2.0.a"
  cmake --build "$work/build" -j"$(nproc)"
  strip "$work/build/uxplay"
  if ldd "$work/build/uxplay" | grep -E "libplist|not found"; then echo "UxPlay dépend d'une bibliothèque de trop" >&2; exit 1; fi
  cp "$work/build/uxplay" "$out/bin/"
  gst="GStreamer (https://gstreamer.freedesktop.org, LGPL) est celui du système."
else
  export MACOSX_DEPLOYMENT_TARGET=13.5
  arch="$(uname -m)"
  # Homebrew keeps openssl out of the compiler's usual folders.
  export CPATH="$(brew --prefix openssl@3)/include"
  fw=/Library/Frameworks/GStreamer.framework/Versions/1.0
  if [ ! -f "$fw/lib/pkgconfig/gstreamer-1.0.pc" ]; then
    while read -r pkg sha; do
      curl -fsSL --retry 3 "https://gstreamer.freedesktop.org/data/pkg/osx/$GST/$pkg" -o "$work/$pkg"
      echo "$sha  $work/$pkg" | shasum -a 256 -c -
      sudo installer -pkg "$work/$pkg" -target / </dev/null
    done <<PKGS
gstreamer-1.0-$GST-universal.pkg $GST_SHA256
gstreamer-1.0-devel-$GST-universal.pkg $GST_DEVEL_SHA256
PKGS
  fi
  cmake -S "$work/src" -B "$work/build" -DCMAKE_BUILD_TYPE=Release -DNO_MARCH_NATIVE=ON -DCMAKE_OSX_ARCHITECTURES="$arch"
  cmake --build "$work/build" -j"$(sysctl -n hw.ncpu)"
  mkdir -p "$out/lib/gstreamer-1.0" "$out/libexec/gstreamer-1.0"
  cp "$work/build/uxplay" "$out/bin/"
  cp "$fw/libexec/gstreamer-1.0/gst-plugin-scanner" "$out/libexec/gstreamer-1.0/"
  for p in coreelements app typefindfunctions playback videoparsersbad rtp rtpmanager udp libav \
    audioconvert audioresample volume level autodetect osxaudio videoconvertscale isomp4; do
    f="$fw/lib/gstreamer-1.0/libgst$p.dylib"
    if [ -f "$f" ]; then cp "$f" "$out/lib/gstreamer-1.0/"; else echo "absent : $p"; fi
  done
  programs() { find "$out" -type f \( -name '*.dylib' -o -name uxplay -o -name gst-plugin-scanner \); }
  # What a program asks for, except the system's own libraries.
  needs() { otool -L -arch "$arch" "$1" | tail -n +2 | awk '{print $1}' | grep -vE '^(/usr/lib/|/System/)' || true; }
  # Every library those need, and the ones these need in turn.
  again=1
  while [ "$again" = 1 ]; do
    again=0
    programs > "$work/list"
    while read -r f; do
      for d in $(needs "$f"); do
        b="$(basename "$d")"
        if [ "$b" = "$(basename "$f")" ] || [ -f "$out/lib/$b" ]; then continue; fi
        if [ -f "$fw/lib/$b" ]; then from="$fw/lib/$b"; elif [ -f "$d" ]; then from="$d"; else echo "introuvable : $d ($f)" >&2; exit 1; fi
        cp -L "$from" "$out/lib/$b"
        again=1
      done
    done < "$work/list"
  done
  # Only this Mac's processor, and libraries looked for next to the program.
  programs > "$work/list"
  while read -r f; do
    chmod u+w "$f"
    if [ "$(lipo -archs "$f" | wc -w)" -gt 1 ]; then
      lipo "$f" -thin "$arch" -output "$work/thin"
      cat "$work/thin" > "$f"
    fi
    case "$f" in
      */lib/gstreamer-1.0/*) up=".." ;;
      */libexec/*) up="../../lib" ;;
      */bin/*) up="../lib" ;;
      *) up="." ;;
    esac
    for d in $(needs "$f"); do install_name_tool -change "$d" "@loader_path/$up/$(basename "$d")" "$f"; done
    case "$f" in *.dylib) install_name_tool -id "@loader_path/$(basename "$f")" "$f" ;; esac
    codesign --force --sign - "$f"
  done < "$work/list" 2> "$work/tools.log" || { cat "$work/tools.log" >&2; exit 1; }
  chmod 755 "$out/bin/uxplay" "$out/libexec/gstreamer-1.0/gst-plugin-scanner"
  while read -r f; do
    if needs "$f" | grep -v '^@loader_path/'; then echo "$f dépend de fichiers absents des autres Mac" >&2; exit 1; fi
  done < "$work/list"
  gst="Avec une partie de GStreamer $GST (https://gstreamer.freedesktop.org, LGPL)."
fi
cat > "$out/README.txt" <<TXT
Récepteur AirPlay de Dualo : UxPlay (https://github.com/FDH2/UxPlay, version $UXPLAY), sous licence GPL-3.0.
$gst
Programme séparé lancé par Dualo, compilé par apps/desktop/scripts/uxplay-unix.sh (https://github.com/lyrad9/dualo).
TXT
du -sh "$out"
