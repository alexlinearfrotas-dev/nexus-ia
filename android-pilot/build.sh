#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_BUILD_TOOLS:?Path to Android build-tools}"
: "${ANDROID_JAR:?Path to android.jar}"
: "${ECJ_JAR:?Path to Eclipse Java compiler JAR}"
: "${NEXUS_KEYSTORE:?Path to private pilot keystore}"
: "${NEXUS_STORE_PASS:?Provide the keystore password as environment variable}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{gen,classes,dex} dist
bt="$ANDROID_BUILD_TOOLS"
"$bt/aapt2" compile --dir res -o "$work/res.zip"
"$bt/aapt2" link -I "$ANDROID_JAR" --manifest AndroidManifest.xml --java "$work/gen" -o "$work/nexus-raw.apk" "$work/res.zip"
mapfile -t java_sources < <(find src "$work/gen" -name '*.java' -print)
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -cp "$ANDROID_JAR" -d "$work/classes" "${java_sources[@]}"
mapfile -t classes < <(find "$work/classes" -name '*.class' -print)
"$bt/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$work/dex" "${classes[@]}"
(cd "$work/dex"; zip -q -0 ../nexus-raw.apk classes.dex)
"$bt/zipalign" -f -v 4 "$work/nexus-raw.apk" "$work/nexus-aligned.apk" >/dev/null
"$bt/apksigner" sign --ks "$NEXUS_KEYSTORE" --ks-key-alias nexus-pilot --ks-pass env:NEXUS_STORE_PASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out dist/NEXUS_IA_4.22_Android_Piloto.apk "$work/nexus-aligned.apk"
"$bt/apksigner" verify --verbose --print-certs dist/NEXUS_IA_4.22_Android_Piloto.apk
"$bt/zipalign" -c 4 dist/NEXUS_IA_4.22_Android_Piloto.apk
"$bt/aapt2" dump badging dist/NEXUS_IA_4.22_Android_Piloto.apk
