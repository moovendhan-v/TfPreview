import { appendFileSync, readFileSync } from "node:fs";

const env = process.env;

/** Marks the comment of one plan, so that the next run changes it instead of adding another. */
const marker = (name: string) => `<!-- tfpreview:${encodeURIComponent(name).replaceAll("-", "%2D")} -->`;

interface Event {
  pull_request?: { number: number; head?: { sha?: string } };
  issue?: { number: number; pull_request?: unknown };
}

export function pullRequest(): { number?: number; commit?: string } {
  if (!env.GITHUB_ACTIONS) throw new Error("--comment works in GitHub Actions only.");
  const event: Event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : {};
  if (event.pull_request) return { number: event.pull_request.number, commit: event.pull_request.head?.sha };
  // A comment such as /plan on a pull request.
  return { number: event.issue?.pull_request ? event.issue.number : undefined, commit: event.issue ? undefined : env.GITHUB_SHA };
}

class Refused extends Error {}

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${env.GITHUB_API_URL ?? "https://api.github.com"}/${path}`, {
    method,
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "tfpreview", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return res.json() as Promise<T>;
  const { message } = (await res.json().catch(() => ({}))) as { message?: string };
  throw new (res.status === 403 || res.status === 404 ? Refused : Error)(`GitHub answered ${res.status}${message ? `: ${message}` : ""}`);
}

interface Comment {
  id: number;
  body?: string;
  html_url: string;
  user: { login: string; type: string } | null;
}

/** Writes the comment on the pull request, or changes the one from before. Says where it went. */
export async function comment(name: string, text: string, number: number | undefined): Promise<string> {
  // Also on the page of the run, which is all there is without a pull request.
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  if (!number) return "This run is not for a pull request. The plan is in the summary of the run.";
  if (!env.GITHUB_TOKEN) throw new Error("Set GITHUB_TOKEN, such as with env: GITHUB_TOKEN: ${{ github.token }}.");
  const repo = `repos/${env.GITHUB_REPOSITORY}`;
  const body = `${marker(name)}\n${text}`;
  try {
    // The token of a workflow belongs to a bot, and may not ask who it is.
    const me = await api<{ login: string }>("GET", "user").catch(() => null);
    for (let page = 1; ; page++) {
      const list = await api<Comment[]>("GET", `${repo}/issues/${number}/comments?per_page=100&page=${page}`);
      // Only an own one: anybody can write a comment that starts the same.
      const old = list.find((c) => c.body?.startsWith(marker(name)) && (me ? c.user?.login === me.login : c.user?.type === "Bot"));
      if (old) return `Updated ${(await api<Comment>("PATCH", `${repo}/issues/comments/${old.id}`, { body })).html_url}`;
      if (list.length < 100) break;
    }
    return `Commented: ${(await api<Comment>("POST", `${repo}/issues/${number}/comments`, { body })).html_url}`;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    // From a fork the token can only read. The plan itself went well, so the run should too.
    process.stdout.write(`::warning title=TF Preview::No comment, the plan is in the summary of the run. ${e.message}. The job needs "permissions: pull-requests: write"; pull requests from forks never have it.\n`);
    return "The plan is in the summary of the run.";
  }
}
