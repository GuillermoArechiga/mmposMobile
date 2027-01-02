import fs from "node:fs";
import path from "node:path";

// Reads the code of an app and says what would make it hard to maintain: blocks copied from one file to another, files
// that grew too long, circular imports, files nothing uses, and shared code that depends on a feature.
//
// The four mmPos repositories keep the same copy of this file, each with its own settings in the test next to it.

const CODE = /\.(m?js|jsx|ts|tsx)$/;
const IS_TEST = /__tests__|\.test\.|\/test\//;
const IMPORT = /(?:from\s*|import\s*\(?\s*|require\(\s*)['"]([^'"]+)['"]/g;
const ENDINGS = ["", ".js", ".jsx", ".mjs", ".ts", ".tsx", ".ios.ts", ".ios.tsx"];
const INDEXES = ["/index.js", "/index.jsx", "/index.ts", "/index.tsx"];

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : filesIn(file);
    return CODE.test(entry.name) && !entry.name.endsWith(".d.ts") ? [file] : [];
  });
}

/** The lines that do something: no imports, comments, blanks or lone brackets. */
function workingLines(text) {
  const lines = [];
  let inImport = false;
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim().replace(/\s+/g, " ");
    if (inImport || line.startsWith("import ")) {
      inImport = !/['"];?$/.test(line);
      return;
    }
    if (line.length > 3 && !/^(\/\/|\/\*|\*|\{\/\*)/.test(line)) lines.push({ line, at: index + 1 });
  });
  return lines;
}

/** Every block of `size` or more equal lines that is in two places. */
function findCopies(files, size) {
  const seen = new Map();
  const copies = [];
  for (const { file, text } of files) {
    const lines = workingLines(text);
    let reported = -1;
    for (let i = 0; i + size <= lines.length; i++) {
      const block = lines.slice(i, i + size).map(({ line }) => line).join("\n");
      const first = seen.get(block);
      if (!first) seen.set(block, { file, at: lines[i].at, index: i });
      else if (i > reported && (first.file !== file || i >= first.index + size)) {
        copies.push(`${file}:${lines[i].at} repeats ${first.file}:${first.at} (${lines[i].line.slice(0, 60)})`);
        reported = i + size - 1;
      }
    }
  }
  return copies;
}

function findCircles(files, imports) {
  const state = new Map();
  const circles = [];
  const visit = (file, trail) => {
    if (state.get(file) === "done") return;
    if (state.get(file) === "open") {
      circles.push([...trail.slice(trail.indexOf(file)), file].join(" → "));
      return;
    }
    state.set(file, "open");
    for (const next of imports.get(file) ?? []) visit(next, [...trail, file]);
    state.set(file, "done");
  };
  files.forEach(({ file }) => visit(file, []));
  return circles;
}

function findUnused(files, imports, entries) {
  const used = new Set();
  const pending = files.map(({ file }) => file).filter((file) => entries.some((entry) => file.startsWith(entry)));
  while (pending.length) {
    const file = pending.pop();
    if (used.has(file)) continue;
    used.add(file);
    pending.push(...(imports.get(file) ?? []));
  }
  return files.map(({ file }) => file).filter((file) => !used.has(file));
}

/**
 * @param {object} rules
 * @param {string} rules.root the folder of the code, relative to where the test runs
 * @param {string[]} rules.entries where the app starts: anything they do not reach is unused
 * @param {Record<string, string>} [rules.alias] import prefixes, e.g. `{ "@/": "src/" }`
 * @param {string[]} [rules.ignore] folders or files that are not read, e.g. translations or generated code
 * @param {string[]} [rules.shared] folders that every feature uses, so they cannot import from `features`
 * @param {string[]} [rules.features]
 * @param {string[]} [rules.unused] files that are kept although the app does not reach them
 * @param {number} [rules.copyLines] how many equal lines in a row are a copy
 * @param {number} [rules.maxLines] how long a file can be
 * @param {Record<string, number>} [rules.longFiles] the ones that are longer, with the length they must not pass
 */
export function checkArchitecture({
  root,
  entries,
  alias = {},
  ignore = [],
  shared = [],
  features = [],
  unused = [],
  copyLines = 12,
  maxLines = 700,
  longFiles = {},
}) {
  const inside = (folders, file) => folders.some((folder) => file.startsWith(folder));
  const files = filesIn(root)
    .filter((file) => !IS_TEST.test(file) && !inside(ignore, file))
    .map((file) => ({ file, text: fs.readFileSync(file, "utf8") }));
  const names = new Set(files.map(({ file }) => file));

  const resolve = (from, target) => {
    const prefix = Object.keys(alias).find((key) => target.startsWith(key));
    if (!prefix && !target.startsWith(".")) return undefined;
    const base = prefix
      ? alias[prefix] + target.slice(prefix.length)
      : path.posix.join(path.posix.dirname(from), target);
    return [...ENDINGS, ...INDEXES].map((ending) => base + ending).find((file) => names.has(file));
  };
  const imports = new Map(
    files.map(({ file, text }) => [
      file,
      [...new Set([...text.matchAll(IMPORT)].map((match) => resolve(file, match[1])).filter(Boolean))],
    ]),
  );

  return {
    copies: findCopies(files, copyLines),
    tooLong: files
      .map(({ file, text }) => ({ file, lines: text.split("\n").length }))
      .filter(({ file, lines }) => lines > (longFiles[file] ?? maxLines))
      .map(({ file, lines }) => `${file} has ${lines} lines`),
    circles: findCircles(files, imports),
    unused: findUnused(files, imports, entries).filter((file) => !inside(unused, file)),
    sharedOnFeatures: files.flatMap(({ file }) =>
      inside(shared, file)
        ? imports.get(file).filter((target) => inside(features, target)).map((target) => `${file} imports ${target}`)
        : [],
    ),
  };
}
