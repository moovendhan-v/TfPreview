# TF Preview

See what a Terraform or OpenTofu plan will create, change and destroy, as an architecture diagram inside VS Code.

![A plan as a diagram](https://tfpreview.cybertechmind.com/vscode.png)

## Start

Open a `.tf` file and click the diagram button at the top right of the editor. TF Preview runs `terraform plan` in that folder and draws the result. Nothing is applied.

The folder needs `terraform init` once, as always.

## What it does

- **Preview Changes** runs a plan and shows it.
- **Show Current State** draws what exists now.
- **Open as Diagram** opens a file you already have: a saved plan (`tfplan`), a JSON plan or state, or a `.tfstate` file. Right-click it in the Explorer.
- **Copy Link to This Diagram** makes a link that opens the same diagram in a browser.
- **Go to code** jumps from a resource in the diagram to its block in your `.tf` files, through modules too.
- Click a resource to see each argument that changes. Click *Destroy* to see only what goes away.
- A warning at the top names the databases, buckets, disks and the like that will be destroyed or replaced.
- Large plans stay readable: what does not change is folded, and opens with a click.
- AWS, Azure, Google Cloud, Kubernetes and any other provider. Save the diagram as PNG or SVG.

All commands are in the Command Palette under **TF Preview**.

## Settings

| Setting | What it is for |
| --- | --- |
| `tfpreview.command` | The program to run, such as `tofu` or a full path. Empty: `terraform`, or `tofu` where there is no `terraform`. |
| `tfpreview.planArguments` | More arguments for the plan, such as `["-var-file=prod.tfvars"]`. |

## Your data

Diagrams are drawn on your computer, and your plan is not sent anywhere. The plan that this extension makes is deleted right after it is read. Values that Terraform marks as sensitive are hidden.

A copied link holds the plan itself, so share it only with people who may see it.

Terraform only runs in folders you trust.

## Icons

The MIT license covers the code, not the icons and logos, which are trademarks of their owners. TF Preview is not made or endorsed by them.

## Elsewhere

The same diagrams [in the browser](https://tfpreview.cybertechmind.com), and from the terminal with `npm install -g tfpreview`.
