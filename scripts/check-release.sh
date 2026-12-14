#!/usr/bin/env bash
# Run from the repository root after cap sync and the Android candidate build.
set -euo pipefail
apk=android/app/build/outputs/apk/debug/app-debug.apk
aab=android/app/build/outputs/bundle/release/app-release.aab
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
bundletool="${BUNDLETOOL_JAR:?Set BUNDLETOOL_JAR to bundletool-all-1.18.1.jar}"
"$tools/apksigner" verify --print-certs "$apk"
"$tools/zipalign" -c -P 16 4 "$apk"
"$tools/aapt" dump badging "$apk" | grep -F "name='com.nidaa.fajr' versionCode='27' versionName='1.0.27'"
jarsigner -verify "$aab" | grep -F 'jar is unsigned.'
java -jar "$bundletool" validate --bundle="$aab" >/dev/null
java -jar "$bundletool" dump manifest --bundle="$aab" | python3 -c '
import sys, xml.etree.ElementTree as ET
manifest = ET.parse(sys.stdin).getroot()
ns = "{http://schemas.android.com/apk/res/android}"
print(manifest.attrib)
assert manifest.get("package") == "com.nidaa.fajr"
assert manifest.get(ns + "versionCode") == "27" and manifest.get(ns + "versionName") == "1.0.27"
assert manifest.find("uses-sdk").get(ns + "targetSdkVersion") == "36"
permissions = {item.get(ns + "name") for item in manifest.findall("uses-permission")}
assert "android.permission.ACCESS_COARSE_LOCATION" in permissions
assert "android.permission.MODIFY_AUDIO_SETTINGS" in permissions
assert not permissions.intersection({"android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.ACCESS_NOTIFICATION_POLICY"})
'
python3 - "$apk" "$aab" <<'PY'
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED

for filename in sys.argv[1:]:
    with ZipFile(filename) as z:
        prefix = "base/assets/" if filename.endswith(".aab") else "assets/"
        recordings = list(Path("public/audio").glob("*.mp3"))
        assert {name for name in z.namelist() if name.endswith(".mp3")} == {prefix + str(path) for path in recordings}
        for path in recordings:
            audio = prefix + str(path)
            assert z.read(audio) == path.read_bytes()
            if filename.endswith(".apk"):
                assert z.getinfo(audio).compress_type == ZIP_STORED
        places = list(Path("public/places").glob("*.tsv"))
        ids = {line.split(b"\t", 1)[0] for path in places for line in path.read_bytes().splitlines() if line}
        assert len(ids) == 172403
        for path in places:
            assert z.read(prefix + str(path)) == path.read_bytes()
        print(filename, "has the reviewed recordings and", len(ids), "offline places in", len(places), "files")
PY
sha256sum "$apk" "$aab"
