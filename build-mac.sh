#!/bin/bash
# Builds Qufla.app on this Mac, tests it, measures it and opens it.
# Working files go to ~/Library/Caches/qufla-build, so that iCloud never copies them. You can delete that folder.
# Needs the Xcode command line tools, Rust and Node. Run it with: bash build-mac.sh
set -eo pipefail
cd "$(dirname "$0")"
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
xcode-select -p >/dev/null 2>&1 || { echo "Install Apple's tools first:  xcode-select --install"; exit 1; }
command -v cargo >/dev/null || { echo "Install Rust first:  https://rustup.rs"; exit 1; }
command -v npx >/dev/null || { echo "Install Node first:  https://nodejs.org"; exit 1; }
if [ "$(cargo --version | cut -d. -f2)" -lt 88 ]; then
  echo "Your Rust is older than 1.88. Installing 1.97 next to it, your default does not change."
  rustup toolchain install 1.97.0 --profile minimal
  export RUSTUP_TOOLCHAIN=1.97.0
fi
export CARGO_TARGET_DIR="$HOME/Library/Caches/qufla-build"
exec > >(tee build-mac.log) 2>&1
echo "== $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) cores, macOS $(sw_vers -productVersion), $(rustc --version)"
echo "== Tests"
cargo test --release 2>&1 | grep -E "^(test |error|warning: unused)|panicked|rounds" || true
echo "== The app"
(cd app && npx --yes @tauri-apps/cli@2.13.1 build --bundles app)
ditto "$CARGO_TARGET_DIR/release/bundle/macos/Qufla.app" Qufla.app
APP=Qufla.app
codesign -dv "$APP" 2>&1 | grep -E "^(Identifier|Signature|CodeDirectory)"
echo "== Second factor: touch the sensor when macOS asks, twice"
cargo test --release -p qufla-app -- --ignored 2>&1 | grep -E "^test |error|panicked" || true
echo "== Speed"
cargo build --release
PATH="$CARGO_TARGET_DIR/release:$PATH" python3 bench/bench.py "${TMPDIR:-/tmp}" 1024 && mv bench-results.json bench-results-mac.json
echo "== Done. Qufla opens now. To keep it, drag $APP to your Applications folder."
open "$APP"
