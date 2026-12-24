#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .build/modules
stage=$(mktemp -d "$PWD/.build/package.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/StarHug Tree.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/public"
cat > "$app/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>StarHug Tree</string>
<key>CFBundleDisplayName</key><string>StarHug Tree</string>
<key>CFBundleExecutable</key><string>StarHugTree</string>
<key>CFBundleIdentifier</key><string>io.github.dyaljw92-ctrl.starhugtree</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
<key>NSCameraUsageDescription</key><string>The camera tracks your hand gestures to reveal the Christmas tree, light the star and explore your album. All processing happens on this Mac. No camera footage is recorded or uploaded.</string>
</dict></plist>
EOF
# Package only the resources that ship with this template.
for item in index.html style.css app.js hands.js render.js night.jpg tree.webp spiral.webp galaxy.webp wish.png christmas.png stars.bin box.m4a chime.wav spiral.wav reveal.wav ignite.wav spread.wav gather.wav settle.wav; do
  [[ -f "public/$item" && ! -L "public/$item" ]] || { echo "Missing resource: $item" >&2; exit 1; }
  cp "public/$item" "$app/Contents/Resources/public/"
done
xcrun swiftc -O -module-cache-path "$PWD/.build/modules" -target "$(uname -m)-apple-macos12.0" \
  bridge/Hand.swift bridge/Engine.swift bridge/main.swift -o "$app/Contents/MacOS/StarHugTree"
codesign --force -s - "$app"
codesign --verify --strict "$app"
dest="$PWD/.build/StarHug Tree.app"
if [[ -e "$dest" ]]; then
  mv "$dest" "$stage/previous.app"
fi
mv "$app" "$dest"
echo "Built $dest"
