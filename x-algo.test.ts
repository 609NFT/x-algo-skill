import { describe, expect, test } from "bun:test";
import { join } from "path";

const CLI_PATH = join(import.meta.dir, "x-algo.ts");

function runCli(...args: string[]) {
  return Bun.spawnSync({
    cmd: [process.execPath, "run", CLI_PATH, ...args],
    stderr: "pipe",
    stdout: "pipe",
  });
}

describe("x-algo CLI", () => {
  test("fails unknown commands", () => {
    expect.assertions(3);
    const result = runCli("scroe");

    expect(result.exitCode).toBe(1);
    expect(result.stderr.toString()).toContain('Unknown command "scroe".');
    expect(result.stdout.toString()).toContain("Commands:");
  });

  test("prints help successfully", () => {
    expect.assertions(3);
    const result = runCli("--help");

    expect(result.exitCode).toBe(0);
    expect(result.stderr.toString()).toBe("");
    expect(result.stdout.toString()).toContain("Commands:");
  });
});
