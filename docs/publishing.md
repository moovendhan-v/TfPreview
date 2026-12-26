# Publishing

| What | Where | When |
| --- | --- | --- |
| Website | tfpreview.cybertechmind.com | Every push to `main`, by Cloudflare |
| `tfpreview` command | npm | A push to `main` that raises `version` in `packages/cli/package.json`, by `.github/workflows/publish.yml` |

The command is tried on Linux, macOS and Windows before it is published. It contains the reader from `src/domain`, so a
change there reaches it only with a new version.

## Once, for npm

npm lets a workflow publish only a package that exists, so the first version is published by hand:

```bash
npm ci
npm login
cd packages/cli && npm publish --access public
```

Then on npmjs.com → `tfpreview` → Settings → Trusted Publisher → GitHub Actions:

- Organization or user: `moovendhan-v`
- Repository: `TfPreview`
- Workflow filename: `publish.yml`
- Allow `npm publish`

No token has to be stored.
