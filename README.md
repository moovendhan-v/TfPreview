# TfPreview

See a Terraform plan or state as an architecture diagram, with everything that will be created, updated,
replaced or destroyed marked. It works with every provider.

```bash
npm install
npm run dev   # http://localhost:3000
```

## From the terminal

```bash
npm install --global tfpreview

terraform plan -out=tfplan
tfpreview tfplan                    # opens the browser
tfpreview                           # the current state
tfpreview --print tfplan            # only prints the link
```

`tfpreview` packs the plan into the link itself: `https://<app>/#<deflated, base64url>`. Browsers do not send what is after
the `#` to the server, and secrets are masked before the link is made. Anyone who has the link can read the plan, and it
stays in the browser's history. Links hold up to a million characters; for a larger plan, unchanged arguments are left out.

**Copy link** on the website makes the same kind of link from the file that is open.

Links lead to <https://tfpreview.cybertechmind.com>. For another copy of the app set `TFPREVIEW_URL`, such as
`http://localhost:3000` for `npm run dev`.

To work on the command itself: `npm run build:cli && npm install --global ./packages/cli`. Releases:
[docs/publishing.md](docs/publishing.md).

## On pull requests

`tfpreview tfplan --comment` in GitHub Actions comments on the pull request with what the plan does, and a diagram. A workflow to
copy is in [packages/cli](packages/cli/README.md#on-pull-requests). [`action.yml`](action.yml) wraps the same command, for
`uses: moovendhan-v/TfPreview@main`. Other people can only use that while this repository is public; the command always works.

## Warnings

When a plan destroys or replaces something that holds data, such as a database, bucket, disk, queue, secret or encryption key,
a warning names it. The list is in `domain/terraform/risk.ts`. It goes by the type of a resource and a few of its settings,
such as `skip_final_snapshot`: whether there is a backup it cannot know. Caches and logs are not on it.

## What it opens

| File | How to get it | Connections |
| --- | --- | --- |
| Plan, JSON | `terraform plan -out tfplan`, then `terraform show -json tfplan > plan.json` | Yes |
| State, JSON | `terraform show -json > state.json` | Yes |
| Raw state (version 4) | `terraform.tfstate`, or `terraform state pull` | Yes |
| Plan, text | Copy the output of `terraform plan` and paste it | No, the text does not contain them |

Files are read in the browser. The app is a static site without a server, and nothing is stored. Values that Terraform
marks as sensitive are hidden, and so are arguments with names such as `password` or `token`. A secret under an ordinary
name that nothing marks as sensitive is shown.

The app opens with a sample. **Plan** and **State** in the sidebar switch between what will happen and what there is; the
state of a plan is the one it was made from, until you import another.

## Icons

1. AWS, Azure, Google Cloud and Kubernetes resources have the vendor's own icon.
2. Resources of about 90 other providers (Cloudflare, Datadog, DigitalOcean, GitHub, MongoDB Atlas, …) have the
   provider's logo, from the open-source [Simple Icons](https://simpleicons.org).
3. Anything else has an icon for its kind, such as a database, a network or a key.

To add a provider, add a line to `domain/icons/providers.ts`. To give a type its own icon, add one to
`domain/terraform/catalog.ts`.

## How it works

```
file ──domain/terraform──▶ Snapshot ──domain/diagram──▶ Diagram ──domain/layout (ELK)──▶ Scene ──▶ SVG
```

- `domain/terraform` reads each format into one model: resources, actions, changed arguments, references.
- `domain/diagram/build.ts` decides what is drawn. Policies, rules and attachments are left out, and connections are
  followed through them. Whatever is destroyed or replaced is always drawn, and a button shows how many
  changes are hidden.
- `domain/share/codec.ts` writes and reads links. `packages/cli` is the command, built from the same reader as the app.
- `stores/preview.ts` (Zustand) holds the open file, the selection and the filters. TanStack Query runs the layout,
  TanStack Table and Virtual the lists. The components in `components/ui` are shadcn/ui.
- Layout, icons and the resource catalog come from [md2arch](https://github.com/moovendhan-v/md2arcch). For the terms of the
  icons see [docs/ICONS.md](docs/ICONS.md).

`npm run build` writes the site to `out/`, for any static host. `npm run deploy` puts it on Cloudflare Workers, as set in
`wrangler.jsonc`. In Cloudflare's Git integration the build command is `npm run build` and the deploy command
`npx wrangler deploy`. `public/_headers` keeps the page from sending anything to another site.

## Samples

`public/samples` and the test fixtures come from a real Terraform run with the AWS provider against
[moto](https://github.com/getmoto/moto), a local imitation of AWS. The accounts and passwords in them are not real.
`mixed.plan.json`, with twelve providers, was written by hand to test icons and connections.

## VS Code

[`packages/vscode`](packages/vscode/README.md) shows the same diagrams in VS Code and runs `terraform plan` for you. It is built from the sources of the website. `npm run vscode:test` tries it in a real VS Code, and `npm run vscode:package` makes the `.vsix`.
