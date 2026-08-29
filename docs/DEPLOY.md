# Running and deploying Nightshift

Nightshift is a pure static site: HTML, CSS and plain JavaScript, no build step
and no runtime dependencies. That makes both running it and deploying it trivial.

---

## Run it locally

### Option A — just open the file

Double-click `index.html`, or open it in a browser. It works straight from
`file://`; there is nothing to build or install.

### Option B — serve it (recommended)

A local server avoids the occasional `file://` quirk and matches how it will run
in production. Any static server works; from the project root
(`landscape/brain-best-practices/`):

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

Other equivalents, if you prefer:

```bash
npx serve .          # Node
ruby -run -e httpd . -p 8000
```

There is also an npm shortcut:

```bash
npm run serve        # python3 -m http.server 8000
```

### Verifying a change

```bash
# syntax-check every file (a loop, because `node --check` only checks its first arg)
npm run check

# the model runs headless under node, with no DOM — the fastest science check
node -e 'require("./js/model.js"); let c={S:.3,W:.2,M:.1};
  for(let d=0;d<5;d++){const r=Rest.compute({sleepHours:8,downtime:.8,caffeine:0,exercise:.7,screens:false,carry:c});
  console.log("day",d+1,"W",r.end.W.toFixed(2),"M",r.end.M.toFixed(2),"rested",r.rested); c=r.end;}'

# then serve it and run the headless smoke test in another terminal
npm run serve &
npm run smoke        # node scripts/smoke.mjs http://127.0.0.1:8000/
```

The smoke test fails on any console error, drives one full day down **both**
evening forks (calm night and late-screens night, so every station fires), and
writes `smoke.png` — **look at it**, because occlusion and label collisions raise
no errors. It needs Playwright once:

```bash
npm i -D playwright && npx playwright install chromium
```

---

## Deploy to GitHub Pages

Because every asset path in `index.html` is **relative** (`css/styles.css`,
`js/iso.js`, …), the site works unchanged whether it is served from a domain root
or from a project sub-path such as `you.github.io/nightshift/`. No `<base>` tag,
no config, no build.

`node_modules/` is dev-only (Playwright) and is already listed in `.gitignore`, so
it never ships.

### One-time: put the project in a repo

If this folder is not yet a git repository:

```bash
cd ~/src/Trager/landscape/brain-best-practices
git init
git add .
git commit -m "Nightshift: isometric explainer of how the brain rests"
```

Then create a repo on GitHub and push. For example, with the GitHub CLI:

```bash
gh repo create nightshift --public --source=. --remote=origin --push
```

or manually:

```bash
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

### Turn on Pages

The simplest method serves the site directly from a branch — no Actions, no
workflow file:

1. On GitHub, open the repo → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/ (root)`**, then **Save**.
4. Wait ~1 minute. The site publishes at:

   ```
   https://<you>.github.io/<repo>/
   ```

Every subsequent `git push` to `main` republishes automatically.

### If the site lives in a subfolder

The steps above assume `index.html` is at the repo root — which it is, once this
`brain-best-practices/` folder is its own repo. If instead you commit it as a
subfolder of a larger repo (e.g. one repo holds both `brain-explainer/` and
`brain-best-practices/` under `landscape/`), branch-based Pages can only serve the
repo root or a top-level `/docs` folder, so use the Actions method below. The
relative paths mean no code changes are needed either way.

### Alternative: GitHub Actions (only if you need it)

If you must serve `brain-best-practices/` from within a bigger repo, add
`.github/workflows/pages.yml`:

```yaml
name: Deploy Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: landscape/brain-best-practices    # the folder that holds index.html
      - id: deployment
        uses: actions/deploy-pages@v4
```

Then set **Settings → Pages → Source** to **GitHub Actions**. Push to `main` and
the workflow publishes the contents of that folder.

### Notes

- No `.nojekyll` file is needed: nothing here is named with a leading underscore,
  so Jekyll leaves every file alone.
- The page makes **no network requests** — no CDN, no fonts, no analytics — so it
  loads instantly and works offline once cached.
- To use a custom domain, add a `CNAME` file at the served root with your domain,
  and configure the DNS as GitHub's Pages settings describe.
