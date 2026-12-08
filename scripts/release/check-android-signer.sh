#!/usr/bin/env bash
set -euo pipefail

# Comprueba el APK final, también cuando procede de otro trabajo de Actions.
expected=${ICARUS_ANDROID_CERT_SHA256//:/}
if [[ ! $expected =~ ^[[:xdigit:]]{64}$ ]]; then
  echo "Configura ICARUS_ANDROID_CERT_SHA256 con la huella del certificado permanente." >&2
  exit 1
fi
signer=$(find "${ANDROID_HOME:?}/build-tools" -name apksigner -type f | sort -V | tail -1)
report=$("$signer" verify --print-certs "$1")
# apksigner escribe «Signer #1 certificate …» o, en versiones recientes, «V2 Signer: certificate …».
actual=$(sed -nE 's/^(Signer #[0-9]+|V[0-9.]+ Signer):? certificate SHA-256 digest: ([[:xdigit:]]+)\r?$/\2/p' <<< "$report" | tr 'A-F' 'a-f' | sort -u)
if [[ ${actual,,} != ${expected,,} ]]; then
  echo "El APK tiene un certificado distinto del configurado para las actualizaciones de Android." >&2
  exit 1
fi
