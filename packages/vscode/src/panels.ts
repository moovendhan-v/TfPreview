import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import type { Shared } from "@/domain/share/codec";
import type { FromPanel, ToPanel } from "@/features/vscode/protocol";

/** Shows a resource in the code. */
export type GoTo = (address: string) => Promise<void>;

interface Open {
  panel: vscode.WebviewPanel;
  shared: Shared;
  goTo: GoTo;
  ready: boolean;
}

/** One panel for each plan or state, used again when it is shown again. */
export class Panels implements vscode.Disposable {
  private readonly open = new Map<string, Open>();
  private readonly heard = new vscode.EventEmitter<FromPanel>();
  /** What the panels say, for the tests. */
  readonly onMessage = this.heard.event;

  constructor(private readonly extension: vscode.Uri) {}

  /** What the panel in front shows. */
  get active(): { shared: Shared; goTo: GoTo } | undefined {
    return [...this.open.values()].find((o) => o.panel.active);
  }

  show(key: string, shared: Shared, folder: vscode.Uri, goTo: GoTo) {
    const it = this.open.get(key) ?? this.create(key, shared, folder, goTo);
    it.shared = shared;
    if (it.ready) this.send(it);
    it.panel.reveal();
  }

  private send({ panel, shared }: Open) {
    void panel.webview.postMessage({ type: "show", ...shared } satisfies ToPanel);
  }

  private create(key: string, shared: Shared, folder: vscode.Uri, goTo: GoTo): Open {
    const dist = vscode.Uri.joinPath(this.extension, "dist");
    // Kept while hidden: it cannot be stored, because plans hold secrets.
    const panel = vscode.window.createWebviewPanel("tfpreview.panel", `Diagram: ${shared.name}`, vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [dist] });
    panel.iconPath = { light: vscode.Uri.joinPath(this.extension, "media", "diagram-light.svg"), dark: vscode.Uri.joinPath(this.extension, "media", "diagram-dark.svg") };
    const it: Open = { panel, shared, goTo, ready: false };
    this.open.set(key, it);
    panel.onDidDispose(() => this.open.delete(key));
    panel.webview.onDidReceiveMessage((m: FromPanel) => {
      this.heard.fire(m);
      if (m.type === "ready") {
        it.ready = true;
        this.send(it);
      } else if (m.type === "code") void it.goTo(m.address);
      else if (m.type === "save") void save(m.name, Buffer.from(m.data, "base64"), folder);
    });
    panel.webview.html = html(panel.webview, dist);
    return it;
  }

  dispose() {
    for (const { panel } of [...this.open.values()]) panel.dispose();
    this.heard.dispose();
  }
}

async function save(name: string, data: Uint8Array, folder: vscode.Uri) {
  const kind = name.split(".").pop()!;
  const to = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.joinPath(folder, name), filters: { [kind.toUpperCase()]: [kind] } });
  if (!to) return;
  try {
    await vscode.workspace.fs.writeFile(to, data);
  } catch (e) {
    void vscode.window.showErrorMessage(`The picture was not saved: ${(e as Error).message}`);
  }
}

/** The page of the panel. It loads nothing from the internet, and cannot send anything there. */
function html(webview: vscode.Webview, dist: vscode.Uri): string {
  const asset = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(dist, file)).toString();
  const nonce = randomBytes(16).toString("base64");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="${asset("panel.css")}" />
  <title>TF Preview</title>
</head>
<body style="padding: 0">
  <div id="root"></div>
  <script nonce="${nonce}" src="${asset("panel.js")}"></script>
</body>
</html>`;
}
