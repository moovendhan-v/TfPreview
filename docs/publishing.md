# Publishing

Push to `main`, and everything that changed is released:

| What | Where | Who does it |
| --- | --- | --- |
| Website | tfpreview.cybertechmind.com | Cloudflare |
| `tfpreview` command | npm, plus a tag and GitHub release | `.github/workflows/publish.yml` |

The command is packed and compared with the one on npm. If nothing in it changed, it is skipped. If something did, it is
tried on Linux and Windows and published. It contains the reader from `src/domain`, so changes there count too.

## Version numbers

A change gets the next patch version (0.1.0 → 0.1.1). The workflow does not commit that number, so `package.json` can be
behind npm. For a bigger step, set a higher `version` in `packages/cli/package.json` and push.

## Once

npm lets a workflow publish only a package that exists. So the first version is published by hand, and then this workflow
is allowed to publish the rest, without a password or token:

```bash
npm ci
npm login
npm publish ./packages/cli --access public
npx npm@latest trust github tfpreview --file publish.yml --repo moovendhan-v/TfPreview --allow-publish
```

npm forgets that permission unless the workflow publishes a version within two days.

On a computer that uses another registry, first run `export npm_config_registry=https://registry.npmjs.org/`.
