# RETUNE WORKS website agent rules

## Scope and architecture

- This repository is the production source for <https://retuneworks.github.io/>.
- Preserve the current HTML, CSS, and Vanilla JavaScript architecture. Do not add a framework, package manager, build step, CMS, paid service, or third-party runtime unless the owner explicitly approves it.
- Preserve the visual design, published content, URL structure, canonical URLs, and GitHub Pages deployment behavior unless the task explicitly requests a change.
- Treat `main` as production. Never commit or push directly to `main`.

## Safe Git workflow

1. Before editing, inspect `git status --short --branch`, the current branch, and the remote `main` revision.
2. Preserve all pre-existing local changes. If they overlap the requested work, stop and explain the conflict.
3. Work on a `codex/` branch created from the latest confirmed `main`.
4. Run the checks below before committing or opening/updating a pull request.
5. Push only the development branch and use a draft pull request by default.
6. Never merge a pull request or change GitHub Pages settings without the owner's explicit approval.
7. Never commit credentials, tokens, private keys, `.env` files, or customer/private data.

## Content and file rules

- Published pages use directory URLs with an `index.html` file, for example `ai/journal/example/index.html` -> `/ai/journal/example/`.
- Use root-relative internal links and asset paths where practical.
- Every published page must retain a unique title, meta description, canonical URL, language, and mobile viewport metadata.
- Images must have meaningful `alt` text (or an explicitly empty `alt` for decorative images), sensible dimensions, and optimized file sizes.
- When adding, removing, or renaming a published page, run `python scripts/generate_sitemap.py` and review `sitemap.xml`.
- Keep `.nojekyll`, `robots.txt`, and existing verification files intact.

## Required checks

From the repository root:

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
```

For a manual preview:

```sh
node scripts/preview.mjs
```

The default URL is `http://localhost:8000/`. In Codex Cloud, bind to all interfaces (the script does this by default) and use the configured HTTP Preview port. If port 8000 is reserved or occupied by the Cloud runtime, use `PORT=3000 node scripts/preview.mjs` and configure HTTP Preview port 3000 instead.

## Review expectations

- Check the changed pages at desktop and mobile widths.
- Verify navigation, internal links, images, JavaScript behavior, the 404 page, `robots.txt`, and `sitemap.xml`.
- Clearly separate Windows-local results from Codex Cloud results in the handoff.
- Report the tested commit SHA and any check that could not be run.
