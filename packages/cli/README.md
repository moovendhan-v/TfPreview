# tfpreview

Open a Terraform or OpenTofu plan as an architecture diagram, from the terminal.

```bash
npm install --global tfpreview

terraform plan -out=tfplan
tfpreview tfplan
```

It packs the plan into a link (compressed, as base64 after the `#`) and opens it in the browser. Values that Terraform
marks as sensitive are masked first. Anyone who has the link can still read the rest of the plan.

| Command | Opens |
| --- | --- |
| `tfpreview tfplan` | A plan saved with `terraform plan -out=tfplan` |
| `tfpreview plan.json` | A JSON plan or state, or a `.tfstate` file |
| `tfpreview` | The current state of the directory |
| `terraform show -json tfplan \| tfpreview` | Anything Terraform prints |

`--print` prints the link instead of opening it. Node 20 or later is needed, and `terraform` or `tofu` for saved plans and
the current state.

Links lead to <https://tfpreview.cybertechmind.com>. To use your own copy of the app, set `TFPREVIEW_URL` to its address.
