#!/usr/bin/env bash
# Tries what people will download: installs it, opens a locked file with it, checks that it stays up, and takes a picture of the screen.
set -euo pipefail
mkdir -p seen
cargo build --release
engine=$PWD/target/release/qufla
echo "The alarm code is 4271." > note.txt
"$engine" lock note.txt
file=$PWD/note.txt.age

case "$RUNNER_OS" in
  Windows)
    ./out/Qufla-windows.exe /S
    app="$LOCALAPPDATA/Qufla/Qufla.exe"
    for _ in $(seq 30); do [ -f "$app" ] && break; sleep 1; done
    "$app" "$(cygpath -w "$file")" &
    sleep 15
    powershell -Command 'Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $i.Save("seen\windows.png")'
    tasklist | grep -i qufla.exe
    ;;
  macOS)
    hdiutil attach -quiet -nobrowse -mountpoint /tmp/dmg out/Qufla-mac.dmg
    cp -R /tmp/dmg/Qufla.app /Applications/
    codesign --verify --deep --strict /Applications/Qufla.app
    lipo -archs /Applications/Qufla.app/Contents/MacOS/Qufla
    open -a /Applications/Qufla.app "$file"
    sleep 12
    screencapture -x seen/mac.png || true
    pgrep -x Qufla
    ;;
  Linux)
    sudo apt-get install -y --no-install-recommends xvfb imagemagick ./out/Qufla-linux.deb
    chmod +x out/Qufla-linux.AppImage
    try() {
      xvfb-run -a -s "-screen 0 800x800x24" bash -c '"$@" & sleep 12; import -window root "seen/$NAME.png"; kill -0 $! && kill $!' try "$@"
    }
    NAME=linux-deb try Qufla "$file"
    NAME=linux-appimage APPIMAGE_EXTRACT_AND_RUN=1 try ./out/Qufla-linux.AppImage "$file"
    ;;
esac
