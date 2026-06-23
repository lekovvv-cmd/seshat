import fs from "node:fs";
import path from "node:path";
import { resolveProjectRoot } from "../schema/loadSchema";

export function resolveCliPath(inputPath: string): string {
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }

  const cwdPath = path.resolve(process.cwd(), inputPath);
  if (fs.existsSync(cwdPath)) {
    return cwdPath;
  }

  return path.resolve(resolveProjectRoot(), inputPath);
}
