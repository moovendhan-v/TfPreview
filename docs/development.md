# Development

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run lint
```

| What | How |
| --- | --- |
| The command | `npm run build:cli && npm install --global ./packages/cli`. Set `TFPREVIEW_URL`, such as to `http://localhost:3000`, to open another copy of the website |
| The extension | `npm run vscode:test` tries it in a real VS Code, `npm run vscode:test:real` also with the `terraform` on your computer, and `npm run vscode:package` makes the `.vsix`. It is built from the sources of the website |
| Releases | [publishing.md](publishing.md) |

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
  icons see [ICONS.md](ICONS.md).

`npm run build` writes the site to `out/`, for any static host. `npm run deploy` puts it on Cloudflare Workers, as set in
`wrangler.jsonc`. In Cloudflare's Git integration the build command is `npm run build` and the deploy command
`npx wrangler deploy`. `public/_headers` keeps the page from sending anything to another site.

## Icons

1. AWS, Azure, Google Cloud and Kubernetes resources have the vendor's own icon.
2. Resources of about 90 other providers (Cloudflare, Datadog, DigitalOcean, GitHub, MongoDB Atlas, …) have the
   provider's logo, from the open-source [Simple Icons](https://simpleicons.org).
3. Anything else has an icon for its kind, such as a database, a network or a key.

To add a provider, add a line to `domain/icons/providers.ts`. To give a type its own icon, add one to
`domain/terraform/catalog.ts`.

## Samples

`public/samples` and the test fixtures come from a real Terraform run with the AWS provider against
[moto](https://github.com/getmoto/moto), a local imitation of AWS. The accounts and passwords in them are not real.
`mixed.plan.json`, with twelve providers, was written by hand to test icons and connections.
