import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Workspace root: SONAR_WORKSPACE, or <repo>/workspace. */
export function workspaceRoot(workspaceDir?: string): string {
  return resolve(workspaceDir ?? process.env.SONAR_WORKSPACE ?? join(repoRoot, "workspace"));
}

export function leadsDir(workspaceDir?: string): string {
  return join(workspaceRoot(workspaceDir), "leads");
}

export function leadDir(slug: string, workspaceDir?: string): string {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`Invalid lead slug: ${JSON.stringify(slug)}`);
  }
  return join(leadsDir(workspaceDir), slug);
}
