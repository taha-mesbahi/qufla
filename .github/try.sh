#!/usr/bin/env bash
# Tries what people will download: installs it, opens a locked file with it, checks that it stays up, and takes a picture of the screen.
set -euo pipefail
mkdir -p seen
# In its own folder: Windows takes qufla.exe, the command, and Qufla.exe, the app, for the same file.
cargo build --release --target-dir target/command
echo "The alarm code is 4271." > note.txt
target/command/release/qufla lock note.txt
file=$PWD/note.txt.age

case "$RUNNER_OS" in
  Windows)
    # Without this, Git Bash takes /S for a folder.
    MSYS_NO_PATHCONV=1 timeout 120 ./out/Qufla-windows.exe /S
    app="$LOCALAPPDATA/Qufla/Qufla.exe"
    "$app" "$(cygpath -w "$file")" > /dev/null 2>&1 &
    sleep 15
    powershell -Command 'Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $i.Save("$PWD\seen\seen-windows.png")'
    MSYS_NO_PATHCONV=1 taskkill /F /IM Qufla.exe
    ;;
  macOS)
    hdiutil attach -quiet -nobrowse -mountpoint /tmp/dmg out/Qufla-mac.dmg
    cp -R /tmp/dmg/Qufla.app /Applications/
    codesign --verify --deep --strict /Applications/Qufla.app
    lipo -archs /Applications/Qufla.app/Contents/MacOS/Qufla
    open -a /Applications/Qufla.app "$file"
    sleep 12
    screencapture -x seen/seen-mac.png || true
    pkill -x Qufla
    ;;
  Linux)
    sudo apt-get install -y -qq --no-install-recommends xvfb imagemagick ./out/Qufla-linux.deb > /dev/null
    # There is no desktop here to answer its questions, and every window would wait 25 seconds for it.
    sudo apt-get remove -y -qq xdg-desktop-portal > /dev/null
    chmod +x out/Qufla-linux.AppImage
    try() {
      xvfb-run -a -s "-screen 0 800x800x24" bash -c '"$@" & sleep 12; import -window root "seen/$NAME.png"; kill $!' try "$@"
      [ "$(identify -format '%k' "seen/$NAME.png")" -gt 100 ] || { echo "$NAME showed nothing"; exit 1; }
    }
    NAME=seen-linux-deb try Qufla "$file"
    NAME=seen-linux-appimage APPIMAGE_EXTRACT_AND_RUN=1 try ./out/Qufla-linux.AppImage "$file"
    ;;
esac
