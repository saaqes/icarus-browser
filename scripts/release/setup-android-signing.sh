#!/usr/bin/env bash
# Configuración inicial desde el equipo del propietario.
set -euo pipefail
umask 077
repo=saaqes/icarus-browser
dir="${HOME}/.icarus-signing"
store="$dir/android-release.p12"
names=$(gh secret list --repo "$repo" --json name --jq '.[].name')
vars=$(gh variable list --repo "$repo" --json name --jq '.[].name')
if grep -Eq '^ICARUS_(KEYSTORE_BASE64|KEYSTORE_PASSWORD|KEY_ALIAS|KEY_PASSWORD)$' <<< "$names" ||
   grep -Fxq ICARUS_ANDROID_CERT_SHA256 <<< "$vars"; then
  echo 'Ya existe configuración de firma. Conserva esa clave y completa la configuración según docs/UPDATES.md.' >&2
  exit 1
fi
mkdir -p "$dir"
read -rsp 'Contraseña de tu almacén (guárdala junto con tu copia de seguridad): ' password
echo
if [[ ! -e $store ]]; then
  read -rsp 'Repite la contraseña: ' confirmation
  echo
  [[ "$password" == "$confirmation" ]] || { echo 'Las contraseñas difieren.' >&2; exit 1; }
  export ICARUS_LOCAL_STORE_PASSWORD="$password"
  keytool -genkeypair -storetype PKCS12 -keystore "$store" -storepass:env ICARUS_LOCAL_STORE_PASSWORD \
    -alias icarus -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=ICARUS Android'
fi
export ICARUS_LOCAL_STORE_PASSWORD="$password"
fingerprint=$(keytool -exportcert -keystore "$store" -storepass:env ICARUS_LOCAL_STORE_PASSWORD -alias icarus | openssl dgst -sha256 -r | cut -d' ' -f1)
base64 < "$store" | tr -d '\r\n' | gh secret set ICARUS_KEYSTORE_BASE64 --repo "$repo"
printf %s "$password" | gh secret set ICARUS_KEYSTORE_PASSWORD --repo "$repo"
printf %s "$password" | gh secret set ICARUS_KEY_PASSWORD --repo "$repo"
printf %s icarus | gh secret set ICARUS_KEY_ALIAS --repo "$repo"
gh variable set ICARUS_ANDROID_CERT_SHA256 --repo "$repo" --body "$fingerprint"
echo "Firma configurada. Conserva una copia de $store y su contraseña."
