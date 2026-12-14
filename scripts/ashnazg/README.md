# Ashnazg Android smoke

The [workflow](../../.github/workflows/ashnazg-android.yml) runs on relevant pushes to `main` and `ci/*ashnazg*` branches, plus manual dispatch. It uses a GitHub-hosted Linux runner with KVM and builds the x86_64 app from the checked-out commit. It does not distribute the APK or change release checks.

The first launch selects the bundled Sticker theme, opens password recovery and returns to sign-in. The selection lives only on the disposable device. No form is submitted.

The pinned Ashnazg CLI installs and launches `com.housegains.app.dev` on a fresh API 35 emulator. The agent reads the Android accessibility tree. Every tap requires the expected app in focus and exactly one enabled, clickable test ID. The next step reads a fresh tree. The test fails on a missing or ambiguous target, timeout, unsettled action or cleanup exception. Logs record the requested identifiers only.

Run `python3 -m unittest discover -s scripts/ashnazg` from the repository root for offline runner tests. The device test requires the Actions environment. Check the final PASS line and the job exit status. A skipped run provides no device evidence. To disable just this test, disable **Ashnazg Android smoke** in Actions.
