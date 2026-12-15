#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cache=$(mktemp -d)
trap 'rm -rf "$cache"' EXIT
jar=$cache/tla2tools.jar
if [[ -n "${TLA_JAR:-}" ]]; then
  cp "$TLA_JAR" "$jar"
else
  curl -fsSL --retry 3 https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar -o "$jar"
fi
echo "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88  $jar" | shasum -a 256 -c -
java -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 1 -metadir "$cache/states" WeekClose
