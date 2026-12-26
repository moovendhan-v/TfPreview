# Security

Please do not report a security problem in a public issue.

On GitHub, open the **Security** tab of this repository and choose **Report a vulnerability**. Only the maintainer sees it. If that button
is not there, open an issue that says only that you would like to report something privately, without any details.

Never send a real plan or state: they can hold secrets. A made-up one that shows the problem is best.

Fixes go into the latest version of the website, the `tfpreview` command and the VS Code extension. Older versions get none.

## What counts

- A value that Terraform marks as sensitive shows up in a diagram, a link or a pull request comment.
- A plan, state or link that runs code, or that makes the website, command or extension send its contents somewhere.
- The extension runs Terraform in a folder that is not trusted.

Known and intended: whoever has a link can read the plan in it, and a secret that nothing marks as sensitive, under an ordinary name, is shown.
