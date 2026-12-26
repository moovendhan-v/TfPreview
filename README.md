# TfPreview

See a Terraform plan or state as an architecture diagram, with everything that will be created, updated,
replaced or destroyed marked.

```bash
npm install
npm run dev   # http://localhost:3000
```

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

## How it works

```
file ──domain/terraform──▶ Snapshot ──domain/diagram──▶ Diagram ──domain/layout (ELK)──▶ Scene ──▶ SVG
```

- `domain/terraform` reads each format into one model: resources, actions, changed arguments, references.
- `domain/diagram/build.ts` decides what is drawn. Policies, rules and attachments are left out, and connections are
  followed through them. Whatever is destroyed or replaced is always drawn, and the toolbar counts what is hidden.
- `stores/preview.ts` (Zustand) holds the open file, the selection and the filters. TanStack Query runs the layout,
  TanStack Table and Virtual the lists. The components in `components/ui` are shadcn/ui.
- Layout, icons and the resource catalog come from [md2arch](https://github.com/moovendhan-v/md2arcch). For the terms of the
  icons see [docs/ICONS.md](docs/ICONS.md).

`npm run build` writes the site to `out/`, for any static host.

## Samples

`public/samples` and the test fixtures come from a real Terraform run with the AWS provider against
[moto](https://github.com/getmoto/moto), a local imitation of AWS. The accounts and passwords in them are not real.
