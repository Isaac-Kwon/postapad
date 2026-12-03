// SPDX-License-Identifier: MIT
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

function resolveGitCommit(): string {
  if (process.env.GITHUB_SHA) {
    return process.env.GITHUB_SHA.slice(0, 12);
  }
  try {
    return execSync("git rev-parse --short=12 HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "dev";
  }
}

/**
 * Stamps <meta name="app-build"> (content hash of emitted assets excluding index.html)
 * and <meta name="app-commit"> into the generated index.html without touching JS chunks.
 */
function buildStampPlugin(): Plugin {
  const commit = resolveGitCommit();
  return {
    name: "postapad-build-stamp",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const hash = createHash("sha256");
      const entries = Object.entries(bundle)
        .filter(([fileName]) => fileName !== "index.html")
        .sort(([a], [b]) => a.localeCompare(b));

      for (const [fileName, item] of entries) {
        hash.update(fileName);
        hash.update("\0");
        if (item.type === "chunk") {
          hash.update(item.code);
        } else {
          hash.update(item.source);
        }
        hash.update("\0");
      }

      const buildHash = hash.digest("hex").slice(0, 16);
      const htmlAsset = bundle["index.html"];
      if (htmlAsset && htmlAsset.type === "asset" && typeof htmlAsset.source === "string") {
        htmlAsset.source = htmlAsset.source
          .replace("__APP_BUILD__", buildHash)
          .replace("__APP_COMMIT__", commit);
      }
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [preact(), buildStampPlugin()],
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/preact") || id.includes("node_modules/@preact/")) {
            return "vendor-preact";
          }
          return undefined;
        },
      },
    },
  },
});
