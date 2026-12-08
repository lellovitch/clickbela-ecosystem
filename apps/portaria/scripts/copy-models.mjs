// Copia os modelos de reconhecimento facial para public/models (servidos pelo próprio sistema,
// sem depender de serviços externos).
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let pkgDir;
try {
  pkgDir = dirname(require.resolve("@vladmandic/face-api/package.json"));
} catch {
  console.log("face-api ainda não instalado; modelos serão copiados na próxima instalação.");
  process.exit(0);
}
const wanted = ["ssd_mobilenetv1_model", "face_landmark_68_model", "face_recognition_model"];
const dest = join(process.cwd(), "public", "models");
mkdirSync(dest, { recursive: true });
for (const m of wanted) {
  for (const ext of ["-weights_manifest.json", ".bin"]) {
    const src = join(pkgDir, "model", m + ext);
    if (existsSync(src)) cpSync(src, join(dest, m + ext));
  }
}
console.log("Modelos faciais copiados para public/models");
