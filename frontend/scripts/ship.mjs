// Put website changes live: npm run ship -- "what you changed"
// Checks the site, commits only frontend/, syncs with main and pushes. The push makes
// GitHub Pages redeploy https://muhammadrumman412.github.io/Hackathon-26/ in about a minute.
import { execFileSync, execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const frontend = fileURLToPath(new URL("..", import.meta.url));
const message = process.argv.slice(2).join(" ").trim();

const npmRun = (script) => execSync(`npm run ${script}`, { cwd: frontend, stdio: "inherit" });
const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const gitLoud = (args, cwd) => execFileSync("git", args, { cwd, stdio: "inherit" });

function fail(text) {
  console.error(`\n${text}`);
  process.exit(1);
}

if (!message) fail('Say what you changed: npm run ship -- "Bigger budget slider"');

const root = git(["rev-parse", "--show-toplevel"], frontend);
const branch = git(["branch", "--show-current"], root);
if (branch !== "main") fail(`You're on branch "${branch}". Switch to main first: git switch main`);

console.log("Checking the website (lint + build)...");
try {
  npmRun("lint");
  npmRun("build");
} catch {
  fail("The website has errors (see above). Fix them, then run ship again. Nothing was pushed.");
}

git(["add", "-A", "--", "frontend"], root);
if (git(["diff", "--cached", "--name-only", "--", "frontend"], root) === "") {
  console.log("\nNo website changes to put live.");
  process.exit(0);
}
git(["commit", "-m", message, "--", "frontend"], root);

try {
  gitLoud(["pull", "--rebase", "origin", "main"], root);
  gitLoud(["push", "origin", "main"], root);
} catch {
  fail(
    "Couldn't sync with GitHub (see the git message above). Your commit is saved locally.\n" +
      "If two people changed the same lines: fix the files, run `git add` + `git rebase --continue`, then `git push origin main`.",
  );
}

console.log("\nPushed. The live site updates in about a minute: https://muhammadrumman412.github.io/Hackathon-26/");
console.log("Deploy progress: https://github.com/MuhammadRumman412/Hackathon-26/actions");
