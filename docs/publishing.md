# Publishing

Push to `main`, and everything that changed is released:

| What | Where | Who does it |
| --- | --- | --- |
| Website | tfpreview.cybertechmind.com | Cloudflare |
| `tfpreview` command | npm, plus a tag and GitHub release | `.github/workflows/publish.yml` |
| VS Code extension | VS Code Marketplace, plus a GitHub release with the `.vsix` | `.github/workflows/publish-vscode.yml` |

The command and the extension are packed and compared with the published ones. If nothing in it changed, it is skipped. If something did, it is
tried first (the command on Linux and Windows, the extension in VS Code) and published. The command contains the reader from `src/domain`, so changes there count too. The extension contains the whole website.

## Version numbers

A change gets the next patch version (0.1.0 → 0.1.1). The workflow does not commit that number, so `package.json` can be
behind npm. For a bigger step, set a higher `version` in `packages/cli/package.json` or
`packages/vscode/package.json` and push.

## Once

### npm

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

### VS Code Marketplace

[marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage) → the publisher
`moovendhan-the-cybertechmind` → Trusted Publishing → Create:

- Repository owner: `moovendhan-v`
- Repository: `TfPreview`
- Workflow: `publish-vscode.yml`
- Environment: leave empty

For a private repository, the workflow has to publish within 48 hours of that, or the policy has to be opened again. Then
start it by hand if needed: Actions → Publish VS Code extension → Run workflow.
