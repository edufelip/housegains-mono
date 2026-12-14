#!/bin/sh
set -eu

info="$1"
rnfb_config='{"app_data_collection_default_enabled":false,"crashlytics_auto_collection_enabled":false,"crashlytics_debug_enabled":false,"messaging_ios_auto_register_for_remote_messages":false}'
encoded_config="$(printf '%s' "$rnfb_config" | /usr/bin/base64 | tr -d '\n')"

/usr/bin/plutil -replace FirebaseDataCollectionDefaultEnabled -bool NO "$info"
/usr/bin/plutil -replace FirebaseCrashlyticsCollectionEnabled -bool NO "$info"
/usr/bin/plutil -replace FirebaseMessagingAutoInitEnabled -bool NO "$info"
/usr/bin/plutil -replace FirebaseAppDelegateProxyEnabled -bool NO "$info"
/usr/bin/plutil -replace FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED -bool YES "$info"
/usr/bin/plutil -replace firebase_json_raw -string "$encoded_config" "$info"
