# Legal page checks

HQ-HG-12 checks `/delete-account/`, `/pt-BR/delete-account/`, `/privacy/` and
`/terms/`. Each page must declare the expected HTML language and include its
expected main heading and section heading. The HTTP check requires a direct
200 response for every route, with redirects treated as failures.

## Local before launch

CI checks the files under `apps/firebase/hosting/public` when the repository
Actions variable `LEGAL_PAGES_BASE_URL` is unset or empty. Run these checks from the repository root.

```sh
python3 -B scripts/check_legal_pages.py --local
python3 -B -m unittest discover -s scripts -p 'test_check_legal_pages.py'
actionlint .github/workflows/ci.yml
```

## Firebase Hosting preview

To create an expiring preview of the public site, run this from the repository root.
The command selects the public Hosting target and skips adding an Auth authorized domain.

```sh
(cd apps/firebase && npx --yes firebase-tools@15.36.0 hosting:channel:deploy hg12-preview --only site --project housegains --expires 7d --no-authorized-domains)
```

Replace the sample origin below with the exact HTTPS origin printed by Firebase.
To have CI use the same preview, set the repository Actions variable
`LEGAL_PAGES_BASE_URL` to that origin. Clear the variable when the preview expires
to return CI to local checks.

```sh
LEGAL_PAGES_BASE_URL=https://housegains--hg12-preview-abcdef.web.app python3 -B scripts/check_legal_pages.py
```

## Promotion and live checks

Only after separate approval, promote the verified public preview before it expires.
This copies the entire public Hosting version, including the invite fallback pages.

```sh
(cd apps/firebase && npx --yes firebase-tools@15.36.0 hosting:clone housegains:hg12-preview housegains:live --project housegains)
```

Set the repository Actions variable `LEGAL_PAGES_BASE_URL` to
`https://housegains.web.app` to make CI check the live site. From the repository
root, use the same origin for a manual check.

```sh
LEGAL_PAGES_BASE_URL=https://housegains.web.app python3 -B scripts/check_legal_pages.py
```

The checker defaults to that live origin in HTTP mode when the environment
variable is unset. It accepts only the live origin and HouseGains Firebase
Hosting preview origins on `web.app`. Use `--local` to explicitly check files.
