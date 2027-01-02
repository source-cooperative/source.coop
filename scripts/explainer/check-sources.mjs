// Compare the Source files that the walkthrough refers to with the last reviewed commits.
//   node scripts/explainer/check-sources.mjs [--gh] [--accept]
// Reads every source: [...] list in public/-/explainer/content, and the code links in the
// Under the hood diagram. --gh signs in with the GitHub CLI, to avoid the limit on anonymous calls.
// --accept records the current state in sources.lock.json, once the affected pages are right.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const dir = path.resolve(import.meta.dirname, "../../public/-/explainer");
const accept = process.argv.includes("--accept");

const box = { EXPLAINER_DATA: { clouds: [] } };
box.window = box;
for (const name of fs.readdirSync(path.join(dir, "content")).sort()) {
  if (!name.endsWith(".js")) continue;
  vm.runInNewContext(fs.readFileSync(path.join(dir, "content", name), "utf8"), box);
}

// Each source list maps a file to one or more sections of the walkthrough.
const uses = new Map();
const repos = ["source.coop", "data.source.coop", "source-coop-cli"];
function add(file, at) {
  if (!uses.has(file)) uses.set(file, []);
  uses.get(file).push(at);
}
function walk(node, at) {
  if (!node || typeof node !== "object") return;
  // Diagram links are [name, text, repo, "path#line"]. A folder ("tree") changes with every commit.
  if (Array.isArray(node) && repos.includes(node[2]) && typeof node[3] === "string" && node[4] !== "tree")
    add(node[2] + ":" + node[3].split("#")[0], at + " (" + node[0] + ")");
  const name = node.label || node.title;
  for (const [k, v] of Object.entries(node)) {
    if ((k === "source" || k.endsWith("Source")) && Array.isArray(v)) {
      for (const file of v) {
        if (typeof file !== "string" || !/^[a-z0-9.-]+:.+$/i.test(file)) throw Error("Invalid reference at " + at);
        add(file, at + (typeof name === "string" ? " (" + name + ")" : ""));
      }
    } else walk(v, Array.isArray(node) ? at + "[" + k + "]" : at + "." + k);
  }
}
for (const [page, tree] of Object.entries(box.CONTENT)) walk(tree, page);

const lockFile = path.join(import.meta.dirname, "sources.lock.json");
const lock = fs.existsSync(lockFile) ? JSON.parse(fs.readFileSync(lockFile, "utf8")) : {};
const headers = { "User-Agent": "explainer-source-check", Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = "Bearer " + process.env.GITHUB_TOKEN;

let flagged = 0, incomplete = false;
const now = {};
const report = { count: uses.size, changes: [], failures: [] };
const section = what => [...new Set(what.map(label => label.split(" (")[0].split(".").slice(0, 2).join(".")))];
for (const [src, what] of uses) {
  const [repo, file] = [src.slice(0, src.indexOf(":")), src.slice(src.indexOf(":") + 1)];
  const url = `https://api.github.com/repos/source-cooperative/${repo}/commits?per_page=1&path=${encodeURIComponent(file)}`;
  const affected = section(what);
  let last;
  try {
    let list;
    if (process.argv.includes("--gh")) {
      list = JSON.parse(execFileSync("gh", ["api", url], { timeout: 20000, encoding: "utf8" }));
    } else {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000), redirect: "error" });
      if (!res.ok) throw Error("GitHub answered " + res.status);
      list = await res.json();
    }
    [last] = list;
  } catch (error) {
    incomplete = true;
    report.failures.push({ file: src, affected, reason: "Unable to check GitHub" });
    console.log("UNCHECKED", src, error.message);
    continue;
  }
  if (!last) { report.changes.push({file: src, affected, kind: "Missing file"}); incomplete = true; console.log(`GONE     ${src}\n         used by ${what.join(", ")}`); flagged++; continue; }
  now[src] = { sha: last.sha.slice(0, 10), date: last.commit.committer.date.slice(0, 10) };
  const was = lock[src];
  if (!was) { report.changes.push({file: src, affected, kind: "New reference"}); flagged++; console.log(`new      ${src} (last changed ${now[src].date})`);
  } else if (was.sha !== now[src].sha) {
    report.changes.push({file: src, affected, kind: "Code changed", date: now[src].date,
      commit: last.commit.message.split("\n")[0].slice(0, 180),
      url: "https://github.com/source-cooperative/" + repo + "/compare/" + was.sha + "..." + now[src].sha});
    flagged++;
    console.log(`CHANGED  ${src}\n         ${was.date} -> ${now[src].date}: ${last.commit.message.split("\n")[0]}\n         used by ${what.join(", ")}\n         https://github.com/source-cooperative/${repo}/compare/${was.sha}...${now[src].sha}`);

  } else console.log(`ok       ${src}`);
}
for (const src of Object.keys(lock)) {
  if (!uses.has(src)) {
    report.changes.push({file: src, affected: [], kind: "Reference removed"});
    console.log("REMOVED  " + src);
    flagged++;
  }
}
if (!uses.size) throw Error("No source files found");
if (accept && !incomplete && flagged) fs.writeFileSync(lockFile, JSON.stringify(now, null, 2) + "\n");
if (incomplete) console.error("Incomplete check. Baseline unchanged.");
else if (flagged) console.log(flagged + (accept ? " changes recorded." : " changes need review."));
else console.log("All " + uses.size + " referenced files match the baseline.");
process.exitCode = incomplete || (flagged && !accept) ? 1 : 0;
if (process.argv.includes("--report")) console.log(JSON.stringify(report));
