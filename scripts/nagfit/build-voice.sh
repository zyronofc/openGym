#!/bin/sh
# Makes the trainer's voice engine for repack.py: <out>/{classes.dex,lib/,nag/}. Needs javac, dalvik-exchange,
# libandroid-23-java (Ubuntu), a kotlin-free JDK, and the unpacked downloads from github.com/k2-fsa/sherpa-onnx:
#   releases/v1.13.8  sherpa-onnx-1.13.8.aar (the last line with the espeak-ng front end the voice needs)
#   asr-models        sherpa-onnx-whisper-base.en, silero_vad.onnx
#   tts-models        vits-piper-en_US-joe-medium
# usage: build-voice.sh <aar dir> <models dir> <capacitor android src> <out>
set -e
aar=$1 models=$2 cap=$3 out=$4 here=$(cd "$(dirname "$0")" && pwd)
android=/usr/lib/android-sdk/platforms/android-23/android.jar
tmp=$(mktemp -d); mkdir -p "$tmp/s" "$tmp/c" "$out/lib/arm64-v8a" "$out/nag/espeak-ng-data/lang/gmw"
javac -nowarn -source 8 -target 8 -bootclasspath $android -d "$tmp/s" $(find "$here/voice/stubs" -name '*.java') "$cap"/annotation/Permission.java "$cap"/annotation/CapacitorPlugin.java "$cap"/PluginMethod.java
javac -nowarn -source 8 -target 8 -bootclasspath $android -cp "$tmp/s:$aar/classes.jar" -d "$tmp/c" "$here/voice/com/nagfit/ear/NagEarPlugin.java"
dalvik-exchange --dex --min-sdk-version=24 --output="$out/classes.dex" "$tmp/c" "$aar/classes.jar"
cp "$aar/jni/arm64-v8a/libonnxruntime.so" "$aar/jni/arm64-v8a/libsherpa-onnx-jni.so" "$out/lib/arm64-v8a/"
w=$models/sherpa-onnx-whisper-base.en v=$models/vits-piper-en_US-joe-medium
cp "$w/base.en-encoder.int8.onnx" "$out/nag/ear-encoder.onnx"; cp "$w/base.en-decoder.int8.onnx" "$out/nag/ear-decoder.onnx"; cp "$w/base.en-tokens.txt" "$out/nag/ear-tokens.txt"
cp "$models/silero_vad.onnx" "$out/nag/vad.onnx"; cp "$v/en_US-joe-medium.onnx" "$out/nag/voice.onnx"; cp "$v/tokens.txt" "$out/nag/voice-tokens.txt"; cp "$v/MODEL_CARD" "$out/nag/VOICE_CARD.txt"
e=$v/espeak-ng-data; cp "$e/en_dict" "$e/intonations" "$e/phondata" "$e/phonindex" "$e/phontab" "$out/nag/espeak-ng-data/"; cp "$e"/lang/gmw/en* "$out/nag/espeak-ng-data/lang/gmw/"
