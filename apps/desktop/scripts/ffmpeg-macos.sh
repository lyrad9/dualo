#!/bin/bash
# Builds ffmpeg and ffprobe for macOS, with only free code (GPL) and only the system's libraries,
# into src-tauri/ffmpeg/. Needs Xcode's command line tools, and nasm on Intel Macs.
set -euo pipefail
FFMPEG=7.1.1
FFMPEG_SHA256=733984395e0dbbe5c046abda2dc49a5544e7e0e1e2366bba849222ae9e3a03b1
X264=b35605ace3ddf7c1a5d67a2eb553f034aef41d55
export MACOSX_DEPLOYMENT_TARGET=13.5

tauri="$(cd "$(dirname "$0")/../src-tauri" && pwd)"
work="$tauri/target/ffmpeg-build"
mkdir -p "$work" "$tauri/ffmpeg"
cd "$work"
jobs="$(sysctl -n hw.ncpu)"

if [ ! -d x264 ]; then
  git init -q x264
  git -C x264 fetch -q --depth 1 https://code.videolan.org/videolan/x264.git "$X264"
  git -C x264 checkout -q FETCH_HEAD
fi
(cd x264 && ./configure --prefix="$work/out" --enable-static --disable-cli --enable-pic && make -j"$jobs" && make install)

curl -fsSL "https://ffmpeg.org/releases/ffmpeg-$FFMPEG.tar.xz" -o ffmpeg.tar.xz
echo "$FFMPEG_SHA256  ffmpeg.tar.xz" | shasum -a 256 -c -
tar -xf ffmpeg.tar.xz
cd "ffmpeg-$FFMPEG"
PKG_CONFIG_PATH="$work/out/lib/pkgconfig" ./configure \
  --disable-autodetect --disable-doc --disable-ffplay --disable-debug --pkg-config-flags=--static \
  --enable-gpl --enable-libx264 --enable-avfoundation --enable-videotoolbox --enable-audiotoolbox --enable-zlib \
  --extra-cflags="-I$work/out/include" --extra-ldflags="-L$work/out/lib"
make -j"$jobs"
cp ffmpeg ffprobe "$tauri/ffmpeg/"
# Only the system's libraries may be needed on the user's Mac.
if otool -L "$tauri/ffmpeg/ffmpeg" | grep -E "/opt/homebrew|/usr/local"; then echo "ffmpeg dépend de Homebrew" >&2; exit 1; fi
