import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { missingSetup, readConfig, workspaceRoot } from "../../src/core/context/index.ts";

type Command = {
  summary: string;
  run: (args: string[]) => number | Promise<number>;
};

export type CheckStatus = "ok" | "warn" | "fail";
export type Check = { id: string; status: CheckStatus; message: string; hint?: string };

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIN_NODE = [22, 18];

export function nodeAtLeast(version: string, min: number[] = MIN_NODE): boolean {
  const [major = 0, minor = 0] = version.replace(/^v/, "").split(".").map(Number);
  return major > min[0] || (major === min[0] && minor >= min[1]);
}

export function runChecks(repoRoot: string = root): Check[] {
  try {
    process.loadEnvFile(join(repoRoot, ".env"));
  } catch {
    // .env is optional
  }
  const checks: Check[] = [];
  const add = (check: Check) => checks.push(check);

  const nodeVersion = process.versions.node;
  add(
    nodeAtLeast(nodeVersion)
      ? { id: "node", status: "ok", message: `Node ${nodeVersion}` }
      : {
          id: "node",
          status: "fail",
          message: `Node ${nodeVersion} is too old (need 22.18 or later)`,
          hint: "Install the Node LTS from https://nodejs.org and open a new terminal.",
        },
  );

  add(
    existsSync(join(repoRoot, "node_modules"))
      ? { id: "dependencies", status: "ok", message: "Dependencies installed" }
      : {
          id: "dependencies",
          status: "fail",
          message: "node_modules not found",
          hint: "Run `npm install`.",
        },
  );

  const linked =
    existsSync(join(repoRoot, ".claude", "skills", "sonar")) ||
    existsSync(join(repoRoot, ".agents", "skills", "sonar"));
  add(
    linked
      ? { id: "skills", status: "ok", message: "Skills linked" }
      : {
          id: "skills",
          status: "warn",
          message: "Skills are not linked yet",
          hint: "Run `npm run sonar -- link-skills`.",
        },
  );

  const workspace = workspaceRoot();
  add(
    existsSync(workspace)
      ? { id: "workspace", status: "ok", message: "workspace/ exists" }
      : {
          id: "workspace",
          status: "warn",
          message: "workspace/ does not exist yet",
          hint: "It is created when you save the first setting.",
        },
  );

  try {
    const config = readConfig();
    add({ id: "config", status: "ok", message: "Config readable" });
    const missing = missingSetup(config);
    add(
      missing.length === 0
        ? { id: "setup", status: "ok", message: "Setup complete" }
        : {
            id: "setup",
            status: "warn",
            message: `Still to configure: ${missing.join(", ")}`,
            hint: "Run the sonar-setup skill to finish.",
          },
    );
  } catch (error) {
    add({
      id: "config",
      status: "fail",
      message: error instanceof Error ? error.message : String(error),
      hint: "Fix or delete workspace/config.json.",
    });
  }

  add(
    process.env.TAVILY_API_KEY
      ? { id: "tavily", status: "ok", message: "TAVILY_API_KEY set (optional)" }
      : {
          id: "tavily",
          status: "ok",
          message: "No TAVILY_API_KEY (optional; the agent uses its own web search)",
        },
  );
  add({
    id: "env-file",
    status: "ok",
    message: existsSync(join(repoRoot, ".env")) ? ".env present" : "No .env file (optional)",
  });
  return checks;
}

function run(args: string[]): number {
  const checks = runChecks();
  const failed = checks.some((check) => check.status === "fail");
  if (args.includes("--json")) {
    console.log(JSON.stringify({ ok: !failed, checks }, null, 2));
  } else {
    for (const check of checks) {
      const hint = check.hint ? ` -> ${check.hint}` : "";
      console.log(`${check.status.toUpperCase().padEnd(4)}  ${check.message}${hint}`);
    }
  }
  return failed ? 1 : 0;
}

export const doctor: Command = {
  summary: "Check the environment and what is still missing in setup [--json]",
  run,
};
