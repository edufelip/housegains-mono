# Legal page checks

HQ-HG-12 checks `/delete-account/`, `/pt-BR/delete-account/`, `/privacy/` and
`/terms/`. Each page must declare the expected HTML language and include its
expected main heading and section heading. The HTTP check requires a direct
200 response for every route, with redirects treated as failures.

## CI and local checks

CI checks the files under `apps/firebase/hosting/public` and makes HTTP requests
to `https://housegains.web.app` by default. Set the repository Actions variable
`LEGAL_PAGES_BASE_URL` to an allowed origin to override the HTTP target. Both
checks must pass. Run these offline checks from the repository root.

```sh
python3 -B scripts/check_legal_pages.py --local
python3 -B -m unittest discover -s scripts -p 'test_check_legal_pages.py'
actionlint .github/workflows/ci.yml
```

## Support and deletion contact

The local check also verifies the visible address and mail link on all 36 public
pages with a support contact across the six supported languages. The HTTP check verifies those
links on the four routes above. The Settings help link opens the localized
deletion instructions separately from the in-app deletion review.

Use `python3 -B scripts/check_legal_pages.py --local` for an offline check.
The optional `--check-mx` flag makes a DNS query with `dig` and requires a
usable mail exchanger. Offline tests simulate successful, empty, null MX and
NXDOMAIN responses. A successful DNS check cannot prove mailbox delivery.
Live contact verification and publication require separate approval.

## Firebase Hosting preview

To create an expiring preview of the public site, run this from the repository root.
The command selects the public Hosting target and skips adding an Auth authorized domain.

```sh
(cd apps/firebase && npx --yes firebase-tools@15.36.0 hosting:channel:deploy hg12-preview --only site --project housegains --expires 7d --no-authorized-domains)
```

Replace the sample origin below with the exact HTTPS origin printed by Firebase.
To have CI use the same preview, set the repository Actions variable
`LEGAL_PAGES_BASE_URL` to that origin. Clear the variable when preview validation
is complete or before the preview expires to restore the live HTTP check.

```sh
LEGAL_PAGES_BASE_URL=https://housegains--hg12-preview-abcdef.web.app python3 -B scripts/check_legal_pages.py
```

## Promotion and live checks

Only after separate approval, promote the verified public preview before it expires.
This copies the entire public Hosting version, including the invite fallback pages.
Before promoting, open the `housegains` site's live release history in Firebase
Hosting and record the currently active version ID and release timestamp in the
release record. If there is no active release, record that there is no rollback target.

```sh
(cd apps/firebase && npx --yes firebase-tools@15.36.0 hosting:clone housegains:hg12-preview housegains:live --project housegains)
```

Clear any preview override so CI checks the live site. From the repository root,
use the live origin for a manual check.

```sh
LEGAL_PAGES_BASE_URL=https://housegains.web.app python3 -B scripts/check_legal_pages.py
```

The checker defaults to that live origin in HTTP mode when the environment
variable is unset. It accepts only the live origin and HouseGains Firebase
Hosting preview origins on `web.app`. Use `--local` to explicitly check files.

## Rollback

After separate approval, restore the recorded version from the Firebase Hosting
release history or set `PREVIOUS_VERSION_ID` to the captured version ID and run
the following command. Verify the active version and repeat the live checks.

```sh
(cd apps/firebase && npx --yes firebase-tools@15.36.0 hosting:clone "housegains@${PREVIOUS_VERSION_ID:?}" housegains:live --project housegains)
```

The first live release on 2026-12-14 at 15:52 UTC used version
`bdf95cad8758b8f7` from `hg12-preview`. The live channel had no prior version.
Disabling Hosting would take the entire public site offline and requires
separate approval.
