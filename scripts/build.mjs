import { spawnSync } from "node:child_process";

const isCloudflareBuild =
  process.env.WORKERS_CI === "1" ||
  process.env.CF_PAGES === "1" ||
  process.env.OPENNEXT_BUILD === "1" ||
  process.argv.includes("--cloudflare");

const isWin = process.platform === "win32";

function runStep(command, args, env = process.env) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: isWin,
    env,
  });

  if (result.error) {
    console.error(`[build] Failed to run "${command} ${args.join(" ")}":`, result.error);
    process.exit(1);
  }
  if (typeof result.status === "number" && result.status !== 0) {
    process.exit(result.status);
  }
  if (result.signal) {
    process.exit(1);
  }
}

const shouldRunOpenNext = isCloudflareBuild && process.env.OPENNEXT_BUILD_RUNNING !== "1";

const nextBuildEnv = shouldRunOpenNext
  ? {
      ...process.env,
      NEXT_PRIVATE_STANDALONE: "true",
      NEXT_PRIVATE_OUTPUT_TRACE_ROOT: process.cwd(),
    }
  : process.env;

runStep("npx", ["next", "build"], nextBuildEnv);

if (shouldRunOpenNext) {
  console.log("[build] Cloudflare environment detected — running OpenNext adapter (--skipNextBuild)...");
  runStep("npx", ["opennextjs-cloudflare", "build", "--skipNextBuild"], {
    ...process.env,
    OPENNEXT_BUILD_RUNNING: "1",
  });
}
