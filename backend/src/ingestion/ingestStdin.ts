import { stdin } from "node:process";

export async function readStdinLines(): Promise<string[]> {
  const chunks: Buffer[] = [];

  for await (const chunk of stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }

  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
}
