import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

// The temporary app records npm arguments without installing packages.
let app;
const at = (file) => path.join(app, file);
const tahoeui = (...args) =>
  spawnSync(process.execPath, [path.join(import.meta.dirname, "tahoeui.mjs"), ...args], {
    cwd: app, encoding: "utf8", env: { PATH: `${at("bin")}:/usr/bin:/bin` },
  });

beforeEach(() => {
  app = mkdtempSync(path.join(tmpdir(), "tahoeui-"));
  mkdirSync(at("bin"));
  writeFileSync(at("bin/npm"), `#!/bin/sh\necho "$@" >> npm.log\n`);
  chmodSync(at("bin/npm"), 0o755);
  writeFileSync(at("package.json"), "{}");
});
afterEach(() => rmSync(app, { recursive: true, force: true }));

test("a component comes with all it builds on, and its packages", () => {
  mkdirSync(at("src/app"), { recursive: true });
  assert.equal(tahoeui("add", "dialog").status, 0);
  for (const file of ["ui/dialog.tsx", "ui/button.tsx", "lib/utils.ts", "styles.css", "NOTICE.md"]) assert.ok(existsSync(at(`src/components/tahoeui/${file}`)), file);
  assert.ok(!existsSync(at("src/components/tahoeui/ui/select.tsx")));
  assert.doesNotMatch(readFileSync(at("src/components/tahoeui/ui/button.tsx"), "utf8"), /Upstream:/);
  const installed = readFileSync(at("npm.log"), "utf8");
  for (const name of ["@ui-sdk/react@", "@invar-ui/icons@", "class-variance-authority@", "tailwindcss@"]) assert.ok(installed.includes(name), name);
  // UI SDK is in beta: npm must not save it with a ^.
  for (const line of installed.trim().split("\n")) assert.equal(line.includes("@ui-sdk/"), line.includes("--save-exact"), line);
});

test("a file the person changed stays until they update, which brings all they added to one version", () => {
  mkdirSync(at("app"));
  tahoeui("add", "button");
  const button = at("components/tahoeui/ui/button.tsx");
  const original = readFileSync(button, "utf8");
  writeFileSync(button, "mine");
  assert.match(tahoeui("add", "dialog").stdout, /ui\/button\.tsx/);
  assert.equal(readFileSync(button, "utf8"), "mine");
  const dialog = at("components/tahoeui/ui/dialog.tsx");
  writeFileSync(dialog, "old");
  assert.equal(tahoeui("update").status, 0);
  assert.equal(readFileSync(button, "utf8"), original);
  assert.notEqual(readFileSync(dialog, "utf8"), "old");
  assert.ok(!existsSync(at("components/tahoeui/ui/select.tsx")));
});

test("a package the project has is left alone, one that is too old is not", () => {
  const have = { "@ui-sdk/react": "0.1.0-beta.26", clsx: "2.9.0", motion: "14.0.9", "class-variance-authority": "0.8.0" };
  writeFileSync(at("package.json"), JSON.stringify({ dependencies: have }));
  for (const [name, version] of Object.entries(have)) {
    mkdirSync(at(`node_modules/${name}`), { recursive: true });
    writeFileSync(at(`node_modules/${name}/package.json`), JSON.stringify({ version }));
  }
  tahoeui("add", "button");
  const names = readFileSync(at("npm.log"), "utf8").trim().split(/\s+/).filter((word) => word.includes("@")).map((spec) => spec.replace(/@[^@]*$/, ""));
  assert.deepEqual(names.filter((name) => name in have).sort(), ["class-variance-authority", "motion"]);
});

test("a wrong name says so and writes nothing", () => {
  const { status, stderr } = tahoeui("add", "button", "buton");
  assert.equal(status, 1);
  assert.match(stderr, /buton/);
  assert.ok(!existsSync(at("components")));
});

test("a failed package install is reported as a failure", () => {
  writeFileSync(at("bin/npm"), "#!/bin/sh\nexit 1\n");
  assert.equal(tahoeui("add", "button").status, 1);
});

test("tool-call's state switch returns from every case instead of falling through", () => {
  mkdirSync(at("src/app"), { recursive: true });
  assert.equal(tahoeui("add", "tool-call").status, 0);
  const source = readFileSync(at("src/components/tahoeui/ui/tool-call.tsx"), "utf8");
  const start = source.indexOf("export function toolState(");
  assert.notEqual(start, -1, "toolState is in ui/tool-call.tsx");
  const body = source.slice(start, source.indexOf("\n}\n", start));
  const switchBody = body.slice(body.indexOf("switch (part.state) {") + "switch (part.state) {".length, body.lastIndexOf("}"));
  const cases = [];
  for (const raw of switchBody.split("\n")) {
    const line = raw.replace(/\/\/.*$/, "").trim();
    if (!line) continue;
    const match = line.match(/^(case\s+.+?|default)\s*:(.*)$/);
    if (match) cases.push(match[2].trim() ? [match[2].trim()] : []);
    else cases.at(-1).push(line);
  }
  assert.ok(cases.length >= 7, "toolState covers every tool state");
  for (const [index, statements] of cases.entries()) {
    if (!statements.length) continue;
    assert.match(statements.at(-1), /^(return|throw)\b.*;$/, `case ${index + 1} returns instead of falling through to the next case`);
  }
});
