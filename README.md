# TF Preview

See what a Terraform or OpenTofu plan will create, change and destroy, as an architecture diagram.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/preview-dark.png">
  <img alt="A plan as a diagram: each resource is marked as created, updated, replaced or destroyed, and a warning names the databases that may lose data" src="docs/images/preview-light.png">
</picture>

- **[Open the website](https://tfpreview.cybertechmind.com)** and drop in a plan. It starts with a sample, and there is nothing to install.
- **From the terminal:** `npm install --global tfpreview`
- **In VS Code:** [TF Preview](https://marketplace.visualstudio.com/items?itemName=moovendhan-the-cybertechmind.tfpreview)
- **On pull requests:** [a comment with the changes and a diagram](#on-pull-requests)

It works with every provider. Your plan is read on your own computer and is not uploaded.

## From the terminal

```bash
terraform plan -out=tfplan
tfpreview tfplan                    # opens the browser
tfpreview                           # the current state
tfpreview --print tfplan            # only prints the link
```

Node 20 or later is needed. More in [packages/cli](packages/cli/README.md).

## In VS Code

![The same diagram inside VS Code, with a button that goes to the code of a resource](public/vscode.png)

Open a `.tf` file and click the diagram button at the top right of the editor. It runs `terraform plan`, draws the result, and takes
you from a resource to its code. More in [packages/vscode](packages/vscode/README.md).

## On pull requests

`tfpreview tfplan --comment` in GitHub Actions comments on the pull request with what the plan does, and a diagram. The comment
holds names, but no values. [Copy the whole workflow](packages/cli/README.md#on-pull-requests), or add this after your
`terraform plan -out=tfplan`:

```yaml
- uses: moovendhan-v/TfPreview@main
  with:
    plan: tfplan
```

The job needs the permission `pull-requests: write`.

## Links

**Copy link** on the website and the `tfpreview` command pack the plan into the link itself, after the `#`. Browsers do not send that
part to the server. **Anyone who has the link can read the plan**, and it stays in the browser's history. Values that are hidden in the
diagram are not in the link either. Links hold up to a million characters; for a larger plan, unchanged arguments are left out.

## Warnings

When a plan destroys or replaces something that holds data, such as a database, bucket, disk, queue, secret or encryption key,
a warning names it. The list is in [`risk.ts`](src/domain/terraform/risk.ts). It goes by the type of a resource and a few of its settings,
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

The website opens with a sample. **Plan** and **State** in the sidebar switch between what will happen and what there is; the
state of a plan is the one it was made from, until you import another.

## Contributing

[docs/development.md](docs/development.md) tells how to run it and how it is built. Report security problems
[privately](SECURITY.md).

## License

[MIT](LICENSE) for the code. The icons and logos of cloud vendors and other products are **not** covered by it: they are trademarks of
their owners. See [NOTICE.md](NOTICE.md). TF Preview is not made or endorsed by HashiCorp, Amazon, Microsoft, Google or any other of
these companies.
