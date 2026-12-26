# tfpreview

Open a Terraform or OpenTofu plan as an architecture diagram, from the terminal.

```bash
terraform plan -out=tfplan
tfpreview tfplan
```

It packs the plan into a link (compressed, as base64 after the `#`) and opens it in the browser. Values that Terraform
marks as sensitive are masked first. `tfpreview --print tfplan` prints the link instead, and `tfpreview --help` shows the rest.

Set `TFPREVIEW_URL` to the address where the app runs. Without it, that is `http://localhost:3000`.
