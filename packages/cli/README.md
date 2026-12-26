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

## On pull requests

In GitHub Actions, `tfpreview --comment` writes what the plan does as a comment on the pull request, with a diagram. The next
run changes that comment instead of adding another.

```yaml
name: Terraform plan
on: pull_request

permissions:
  contents: read
  pull-requests: write

jobs:
  plan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - run: terraform init
      - run: terraform plan -input=false -out=tfplan
      - run: npx --yes tfpreview@0 tfplan --comment
        env:
          GITHUB_TOKEN: ${{ github.token }}
```

Terraform also needs access to your cloud account, as in any workflow that plans.

- The comment names resources and arguments, but no values. `--link` adds a link to the full diagram, which does hold the
  values, for anyone who can read the comment.
- For several plans in one pull request, run it in each directory, or tell them apart with `--name production`.
- The plan is also on the page of the run. For pull requests from forks, which may not comment, it is only there.

Links lead to <https://tfpreview.cybertechmind.com>. To use your own copy of the app, set `TFPREVIEW_URL` to its address.
