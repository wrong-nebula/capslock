#!/usr/bin/env zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="Capslock"
BUNDLE_DIR="$ROOT_DIR/build/${APP_NAME}.app"
CONTENTS_DIR="$BUNDLE_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"

CONFIG="${1:-release}"
EXTRA_FLAGS=("${@:2}")

echo "Building CAPSLOCK ($CONFIG)..."
cd "$ROOT_DIR"
BUILD_ARGS=(-c "$CONFIG")
CLT_CXX="/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk/usr/include/c++/v1"
if [ -d "$CLT_CXX" ]; then
    BUILD_ARGS+=(-Xcxx -isystem -Xcxx "$CLT_CXX")
fi
if [ "$CONFIG" = "release" ]; then
    BUILD_ARGS+=(-Xswiftc -Osize -Xlinker -dead_strip)
fi
swift build "${BUILD_ARGS[@]}" "${EXTRA_FLAGS[@]}"

BIN_PATH="$(swift build "${BUILD_ARGS[@]}" "${EXTRA_FLAGS[@]}" --show-bin-path)/ShiftOverlay"

rm -rf "$BUNDLE_DIR"
mkdir -p "$MACOS_DIR" "$CONTENTS_DIR/Resources"
cp "$BIN_PATH" "$MACOS_DIR/$APP_NAME"
chmod +x "$MACOS_DIR/$APP_NAME"
if [ "$CONFIG" = "release" ]; then
    strip -x "$MACOS_DIR/$APP_NAME" || true
fi

# Scrub any SwiftPM-embedded local build-dir path ($HOME/...) with an equal-length neutral path
python3 - "$MACOS_DIR/$APP_NAME" "$HOME" <<'PY'
import sys, re
bin_path, home_dir = sys.argv[1], sys.argv[2]
data = open(bin_path, "rb").read()
home_bytes = home_dir.encode("utf-8")
if home_bytes in data:
    # Replace full path prefix up to .build/ or just $HOME with equal-length neutral ASCII
    neutral = b"/opt/capslock" + b"/" * max(0, len(home_bytes) - len(b"/opt/capslock"))
    neutral = neutral[:len(home_bytes)]
    data = data.replace(home_bytes, neutral)
    open(bin_path, "wb").write(data)
PY

if strings "$MACOS_DIR/$APP_NAME" | grep -iq "$USER"; then
    echo "ERROR: local username leaked in binary $MACOS_DIR/$APP_NAME" >&2
    exit 1
fi
if [ -d "$ROOT_DIR/Resources/Artwork" ]; then
    cp -R "$ROOT_DIR/Resources/Artwork" "$CONTENTS_DIR/Resources/Artwork"
fi
if [ -d "$ROOT_DIR/chrome-extension" ]; then
    cp -R "$ROOT_DIR/chrome-extension" "$CONTENTS_DIR/Resources/chrome-extension"
fi
if [ -d "$ROOT_DIR/web-sdk" ]; then
    cp -R "$ROOT_DIR/web-sdk" "$CONTENTS_DIR/Resources/web-sdk"
fi
if [ -f "$ROOT_DIR/Resources/AppIcon.icns" ]; then
    cp "$ROOT_DIR/Resources/AppIcon.icns" "$CONTENTS_DIR/Resources/AppIcon.icns"
fi

cat > "$CONTENTS_DIR/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>en</string>
    <key>CFBundleExecutable</key>
    <string>Capslock</string>
    <key>CFBundleIdentifier</key>
    <string>gg.capslock.overlay</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>Capslock</string>
    <key>CFBundleDisplayName</key>
    <string>CAPSLOCK</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>0.3.0</string>
    <key>CFBundleVersion</key>
    <string>3</string>
    <key>LSMinimumSystemVersion</key>
    <string>15.0</string>
    <key>LSUIElement</key>
    <true/>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSLocalNetworkUsageDescription</key>
    <string>CAPSLOCK connects to local engines and tools such as Unreal Engine Remote Control, VRChat OSC, and OBS WebSocket.</string>
    <key>NSMicrophoneUsageDescription</key>
    <string>CAPSLOCK uses the microphone for local push-to-talk voice control and party comms.</string>
    <key>NSSpeechRecognitionUsageDescription</key>
    <string>CAPSLOCK uses on-device Apple Neural Engine speech recognition for zero-latency voice commands.</string>
    <key>CFBundleURLTypes</key>
    <array>
        <dict>
            <key>CFBundleURLName</key>
            <string>gg.capslock.overlay.invite</string>
            <key>CFBundleURLSchemes</key>
            <array>
                <string>capslock</string>
                <string>shift</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
EOF

echo "Ad-hoc signing $BUNDLE_DIR..."
codesign --force --deep --sign - --identifier "gg.capslock.overlay" "$BUNDLE_DIR"
codesign --verify --deep --strict "$BUNDLE_DIR"

echo "Built & verified $BUNDLE_DIR"
echo "Run with: open \"$BUNDLE_DIR\""
