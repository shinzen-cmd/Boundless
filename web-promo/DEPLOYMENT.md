# Deploying the Boundless Promotional Webpage (`web-promo/`)

`web-promo/` is a self-contained static promotional site with zero npm build dependencies and no coupling to the mobile Expo/Metro bundle.

## Local Build & Verification

From the repository root:

```sh
node web-promo/build.mjs
```

This generates `web-promo/dist/`, copies `index.html`, `privacy.html`, `terms.html`, `styles.css`, `app.js`, and `assets/`, verifies every internal link and `#fragment`, and enforces editorial compliance (`#FDF8F8`, `#BD5568`, zero Unicode emojis, and strict line-art icons).

To preview `web-promo/dist/` locally:

```sh
npx serve web-promo/dist
```

---

## Option 1: Vercel (Recommended)

1. Import the repository in Vercel and set **Root Directory** to `web-promo`.
2. Vercel automatically reads `web-promo/vercel.json` (`buildCommand: "node build.mjs"`, `outputDirectory: "dist"`).
3. In **Project Settings -> Domains**, add your apex domain (e.g., `boundlessapp.co`) and `www.boundlessapp.co`.
4. Configure the DNS records shown by Vercel at your registrar:
   - **Apex (`@`)**: `A` record -> `76.76.21.21`
   - **Subdomain (`www`)**: `CNAME` record -> `cname.vercel-dns.com.`
5. Wait for automatic TLS/HTTPS certificate issuance (Let's Encrypt) and enable redirect from `www` to apex (or vice versa).

---

## Option 2: Netlify

1. Create a new site from Git and set **Base directory** to `web-promo`.
2. Netlify reads `web-promo/netlify.toml` (`command = "node build.mjs"`, `publish = "dist"`).
3. Go to **Domain management -> Add custom domain** and enter your domain (`boundlessapp.co`).
4. Add DNS records at your registrar (or delegate DNS to Netlify DNS):
   - **Apex (`@`)**: `A` record -> `75.2.60.5` (or `ALIAS`/`ANAME` if supported)
   - **Subdomain (`www`)**: `CNAME` record -> `<your-site-name>.netlify.app.`
5. Provision the free TLS/HTTPS certificate under **HTTPS -> Verify DNS configuration**.

---

## Option 3: Cloudflare Pages

1. Connect your repository in Cloudflare Pages.
2. Set **Root directory** (or build path) to `web-promo`, **Build command** to `node build.mjs`, and **Build output directory** to `dist`.
3. Under **Custom domains**, add `boundlessapp.co` and `www.boundlessapp.co`.
4. If your domain's nameservers are on Cloudflare, `CNAME` flattening and Universal SSL (`Full (strict)`) are configured automatically.

---

## Option 4: GitHub Pages with `CNAME`

1. Build `web-promo/dist/` in CI (or locally) and publish the contents of `web-promo/dist/` to your `gh-pages` branch (or GitHub Actions Pages artifact).
2. Copy `web-promo/CNAME.example` to `CNAME` inside the published root (`web-promo/dist/CNAME`) and replace `boundlessapp.co` with your real custom domain (one line, no protocol or trailing slash).
3. At your DNS provider, configure:
   - **Apex (`@`)** `A` records pointing to GitHub Pages IPs:
     - `185.199.108.153`
     - `185.199.109.153`
     - `185.199.110.153`
     - `185.199.111.153`
   - **Subdomain (`www`)** `CNAME` record -> `<your-github-username>.github.io.`
4. In GitHub **Repository Settings -> Pages**, enter your custom domain and check **Enforce HTTPS** once DNS propagation completes.
