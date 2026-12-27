// Balanced brackets checker for make.fun (program/v1).
//
// The grader mounts one input file at /input/<id>.in (or, under
// grade-local --driver process, in $MAKEFUN_INPUT_DIR) and expects the
// answer at /output/<id>.out (or $MAKEFUN_OUTPUT_DIR). The working
// directory is not this repository, so nothing here is resolved from it.
//
// Method: scan the raw bytes once. The six bracket characters and LF are
// ASCII, and every byte of a multi-byte UTF-8 sequence is >= 0x80, so no
// other character (emoji, look-alike brackets, a BOM, NUL, separators
// such as U+2028) can ever be mistaken for a bracket or a line end.
// A line ends at LF and nowhere else; the file ends with one trailing LF,
// so an empty last line shows up as two LFs in a row and still earns its
// own verdict, while the final LF itself starts no extra line.

import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LF = 10;
const OPEN_PAREN = 40; // (
const CLOSE_PAREN = 41; // )
const OPEN_BRACKET = 91; // [
const CLOSE_BRACKET = 93; // ]
const OPEN_BRACE = 123; // {
const CLOSE_BRACE = 125; // }

function matchingCloser(opener: number): number {
  if (opener === OPEN_PAREN) return CLOSE_PAREN;
  if (opener === OPEN_BRACKET) return CLOSE_BRACKET;
  return CLOSE_BRACE;
}

// One verdict per input line, in order. `stack` holds the closers the
// currently open brackets are waiting for, innermost last; it is reset
// at every LF so nothing carries over from one line to the next. Once a
// line is known unbalanced, its remaining bytes are skipped up to the LF
// (the verdict cannot change), which keeps faulty long lines cheap.
function verdicts(data: Buffer): string {
  const out: string[] = [];
  let stack = new Uint8Array(16384);
  let depth = 0;
  let bad = false;
  let sawByteOnLine = false;

  for (let i = 0; i < data.length; i++) {
    const byte = data[i];
    if (byte === LF) {
      out.push(!bad && depth === 0 ? "true\n" : "false\n");
      depth = 0;
      bad = false;
      sawByteOnLine = false;
      continue;
    }
    sawByteOnLine = true;
    if (bad) continue;
    if (byte === OPEN_PAREN || byte === OPEN_BRACKET || byte === OPEN_BRACE) {
      if (depth === stack.length) {
        const grown = new Uint8Array(stack.length * 2);
        grown.set(stack);
        stack = grown;
      }
      stack[depth++] = matchingCloser(byte);
    } else if (byte === CLOSE_PAREN || byte === CLOSE_BRACKET || byte === CLOSE_BRACE) {
      if (depth === 0 || stack[depth - 1] !== byte) {
        bad = true;
      } else {
        depth--;
      }
    }
    // Every other byte is ignored entirely.
  }

  // The brief guarantees one trailing LF, so this only fires on a final
  // line that lacks one; a file ending in LF gets no extra verdict.
  if (sawByteOnLine) {
    out.push(!bad && depth === 0 ? "true\n" : "false\n");
  }
  return out.join("");
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const names = readdirSync(inputDir)
    .filter((name) => name.endsWith(".in"))
    .sort();
  if (names.length === 0) {
    throw new Error(`no .in file in ${inputDir}`);
  }
  const id = names[0].slice(0, -".in".length);
  const data = readFileSync(join(inputDir, names[0]));

  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, `${id}.out`);
  process.umask(0o022);
  writeFileSync(outputPath, verdicts(data), "utf8");
  // Outputs are collected as another user; keep the file world-readable.
  // (Never chmod the output directory itself.)
  chmodSync(outputPath, 0o644);
}

main();
