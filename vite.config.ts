import { readdirSync } from "node:fs";
import path from "node:path";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type Plugin } from "vite";

const VIRTUAL_WRITTEN_ID = "virtual:written-pages";
const RESOLVED_VIRTUAL_WRITTEN_ID = `\0${VIRTUAL_WRITTEN_ID}`;

function writtenPagesPlugin(): Plugin {
  let topicsDir = "";

  function scanWrittenFiles(): string[] {
    const files: string[] = [];
    let entries;
    try {
      entries = readdirSync(topicsDir, { withFileTypes: true });
    } catch {
      return files;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      for (const child of readdirSync(path.join(topicsDir, entry.name), { withFileTypes: true })) {
        if (child.isFile() && child.name.endsWith(".tsx")) {
          files.push(`topics/${entry.name}/${child.name}`);
        }
      }
    }
    return files.sort();
  }

  return {
    name: "written-pages",
    configResolved(config) {
      topicsDir = path.resolve(config.root, "src/topics");
    },
    resolveId(id) {
      if (id === VIRTUAL_WRITTEN_ID) return RESOLVED_VIRTUAL_WRITTEN_ID;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_WRITTEN_ID) return;
      return `export const writtenFiles = new Set(${JSON.stringify(scanWrittenFiles())});`;
    },
    configureServer(server) {
      const isTopicPage = (file: string) => {
        const rel = path.relative(topicsDir, file);
        if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || !rel.endsWith(".tsx")) {
          return false;
        }
        return rel.split(path.sep).length === 2;
      };
      const invalidate = (file: string) => {
        if (!isTopicPage(file)) return;
        for (const env of Object.values(server.environments)) {
          const mod = env.moduleGraph.getModuleById(RESOLVED_VIRTUAL_WRITTEN_ID);
          if (mod) env.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("add", invalidate);
      server.watcher.on("unlink", invalidate);
    },
  };
}

export default defineConfig({
  base: "/look-and-feel/",
  plugins: [writtenPagesPlugin(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
});
