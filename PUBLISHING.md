# Publishing

Three steps: publish to npm, list it in the community catalog, and let users
install it from the harness.

The package is `@tian12317/dsh-usage-stats` — the unscoped name
`dsh-usage-stats` was already taken on npm by an unrelated plugin, so the
package lives under the author's scope with `publishConfig.access: public`.

## 1. Publish the package

```sh
npm login --registry=https://registry.npmjs.org      # once
npm publish --registry=https://registry.npmjs.org
```

Publishing needs 2FA: either answer npm's one-time-password prompt, or create a
**granular access token with “Bypass 2FA”** and export it:

```sh
NODE_AUTH_TOKEN=npm_xxx npm publish --registry=https://registry.npmjs.org
```

The manifest is npm-ready: `license`, `repository`, `homepage`, `files`,
`keywords`, `publishConfig` and `engines` are set, and `npm pack --dry-run`
ships 12 files (~136 kB). Bump the version through the release script so the
tag, the commit and the manifest never drift:

```sh
node scripts/release.mjs patch "fix: …"
```

`private` is intentionally absent — the package is meant to be published.

## 2. List it in the community catalog

The in-app market reads a JSON index (format 1) served from
`dsh-plugin-catalog`, mirrored at `https://awesome-dsh-plugin.com/index.json`
and `https://dshmarket.com/index.json`. Add one entry for the package to that
catalog's source and open a PR:

```json
{
  "name": "dsh-usage-stats",
  "version": "0.2.0",
  "description": "用量/Usage tab: per-request tokens, cost, speed and provider quota for Harness, Codex CLI and Claude Code",
  "repository": "https://github.com/<your-account>/dsh-usage-stats",
  "kind": "bundle",
  "tags": ["usage", "cost", "quota", "codex", "claude-code"]
}
```

Keep the entry's version equal to `package.json` — the market compares them to
show an update. The exact field set is whatever the catalog's README pins; the
row above is the shape the current mirrors accept.

Until the entry lands, users can still install the package directly by name or
by directory (see below), so the catalog is a discovery step, not a gate.

## 3. What users run

```sh
dsh plugin add dsh-usage-stats           # from npm
```

or, from a clone:

```
Plugins → Add plugin → pick the repository directory
```

A bundle install links the directory, so a `git pull` plus a page reload is
enough for the next version; an npm install needs `dsh plugin add` again with
the new version.

## Versioning rules

- `patch` — parser fixes, copy, styling.
- `minor` — a new surface or metric that stays compatible with the existing
  config keys.
- `major` — a config or response shape change that would break an existing
  `cordis.patch.yml`.

Every release: bump → `CHANGELOG.md` entry → `scripts/release.mjs` → `npm
publish` → `git push --follow-tags`.
