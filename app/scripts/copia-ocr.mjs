// Copia nell'app i file dell'OCR (Tesseract): così funziona senza dipendere da CDN esterni e, dopo il primo uso, anche offline.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const qui = dirname(fileURLToPath(import.meta.url));
const dest = join(qui, "..", "public", "ocr");
mkdirSync(dest, { recursive: true });

const tesseract = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(createRequire(join(tesseract, "package.json")).resolve("tesseract.js-core/package.json"));
const ita = dirname(require.resolve("@tesseract.js-data/ita/package.json"));

const file = [
  [join(tesseract, "dist", "worker.min.js"), "worker.min.js"],
  // Solo le varianti LSTM (il motore usato); il browser ne scarica una sola, quella adatta al telefono.
  ...["tesseract-core-lstm", "tesseract-core-simd-lstm", "tesseract-core-relaxedsimd-lstm"].map((n) => [join(core, `${n}.wasm.js`), `${n}.wasm.js`]),
  [join(ita, "4.0.0_best_int", "ita.traineddata.gz"), "ita.traineddata.gz"],
];
for (const [da, a] of file) {
  if (!existsSync(da)) throw new Error(`File OCR mancante: ${da}`);
  copyFileSync(da, join(dest, a));
}
console.log(`OCR: ${file.length} file copiati in public/ocr`);
