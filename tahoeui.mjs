#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const HELP = `tahoeui: add Tahoe UI to your project as source

  npx tahoeui init                 the theme and the provider
  npx tahoeui add button select    components, with everything they need
  npx tahoeui update               bring everything you added up to date; your edits to it are replaced
  npx tahoeui list                 every component

  --dir <path>   where the files go (default: components/tahoeui, in src/ if your app is there)`;

const HERE = import.meta.dirname;
const { items } = JSON.parse(readFileSync(path.join(HERE, "system.json"), "utf8"));

const stop = (message) => {
  console.error(message);
  process.exit(1);
};

/** The names and all they build on, in the order they build on each other. */
function withNeeds(names) {
  const found = new Set();
  const visit = (name) => {
    if (found.has(name)) return;
    for (const need of items[name].needs ?? []) visit(need);
    found.add(name);
  };
  names.forEach(visit);
  return [...found];
}

/** The first of these files in this folder or one above it. */
function findUp(names) {
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    const name = names.find((n) => existsSync(path.join(dir, n)));
    if (name) return path.join(dir, name);
    if (dir === path.dirname(dir)) return undefined;
  }
}

function defaultDir() {
  const places = ["src/components/tahoeui", "components/tahoeui"];
  const inSrc = existsSync("src") && !existsSync("app") && !existsSync("pages");
  return places.find((p) => existsSync(p)) ?? places[inSrc ? 0 : 1];
}

const splitSpec = (spec) => [spec.slice(0, spec.lastIndexOf("@")), spec.slice(spec.lastIndexOf("@") + 1)];

/** Whether the project lists this package and has a version of it that fits. Ranges here are exact or ^. */
function isInstalled(spec, project) {
  const [name, range] = splitSpec(spec);
  if (!project.dependencies?.[name] && !project.devDependencies?.[name]) return false;
  const file = findUp([`node_modules/${name}/package.json`]);
  if (!file) return false;
  const { version } = JSON.parse(readFileSync(file, "utf8"));
  if (!range.startsWith("^")) return version === range;
  if (version.includes("-")) return false;
  const have = version.split(".").map(Number);
  const want = range.slice(1).split(".").map(Number);
  const fixed = want.findIndex((n) => n > 0);
  const differs = have.findIndex((n, i) => n !== want[i]);
  return differs === -1 || (differs > fixed && have[differs] > want[differs]);
}

function packageManager() {
  const locks = { "pnpm-lock.yaml": "pnpm", "yarn.lock": "yarn", "bun.lock": "bun", "bun.lockb": "bun", "package-lock.json": "npm" };
  const lock = findUp(Object.keys(locks));
  const runner = process.env.npm_config_user_agent?.split("/")[0];
  return lock ? locks[path.basename(lock)] : ["pnpm", "yarn", "bun"].includes(runner) ? runner : "npm";
}

function add(names, { dir = defaultDir(), packages: more = [] }, overwrite = false) {
  const unknown = names.filter((name) => !Object.hasOwn(items, name));
  if (unknown.length) stop(`No component named ${unknown.join(", ")}. Run npx tahoeui list to see them all.`);
  if (!existsSync("package.json")) stop("There is no package.json here. Run this in your app's folder.");

  const all = withNeeds(names);
  const written = [];
  const kept = [];
  for (const file of all.flatMap((name) => items[name].files)) {
    const target = path.join(dir, file);
    const source = readFileSync(path.join(HERE, "source", file), "utf8");
    const current = existsSync(target) ? readFileSync(target, "utf8") : undefined;
    if (current === source) continue;
    if (current !== undefined && !overwrite) {
      kept.push(target);
      continue;
    }
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, source);
    written.push(target);
  }
  console.log(`${names.join(", ")}: ${written.length} ${written.length === 1 ? "file" : "files"} written to ${dir}`);
  if (kept.length) console.log(`Left alone because they differ from this version (npx tahoeui update replaces them):\n${kept.map((file) => `  ${file}`).join("\n")}`);

  const project = JSON.parse(readFileSync("package.json", "utf8"));
  const packages = [...new Set([...all.flatMap((name) => items[name].packages ?? []), ...more])].filter((spec) => !isInstalled(spec, project));
  if (!packages.length) return;
  const manager = packageManager();
  // npm would save an exact version with a ^, so those go in a command of their own.
  const ranged = packages.filter((spec) => splitSpec(spec)[1].startsWith("^"));
  const exact = packages.filter((spec) => !ranged.includes(spec));
  const commands = manager === "npm" ? [["install", "--save-exact", ...exact], ["install", ...ranged]] : [["add", ...packages]];
  // Windows starts these through its shell, which would read a bare ^ as an escape.
  const windows = process.platform === "win32";
  for (const args of commands.filter((args) => args.some((arg) => packages.includes(arg)))) {
    console.log(`\n${manager} ${args.join(" ")}`);
    const { status } = spawnSync(manager, windows ? args.map((arg) => `"${arg}"`) : args, { stdio: "inherit", shell: windows });
    if (status !== 0) stop("\nThe files are in place, but not every package was installed. Fix what is reported above and run this again.");
  }
}

const FONT = "https://api.fontshare.com/v2/css?f[]=switzer@1&display=swap";

/** A Vite app that starts from its own index.html: the file the page loads, the config, and whether
 *  Tailwind already runs in it. Any other app gives undefined. */
function viteApp() {
  if (!existsSync("package.json") || !existsSync("index.html")) return undefined;
  const { dependencies, devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
  const listed = { ...dependencies, ...devDependencies };
  if (!listed.vite) return undefined;
  const entry = readFileSync("index.html", "utf8").match(/\bsrc=["']\.?\/?([^"':]+\.[jt]sx)["']/)?.[1] ?? "src/main.tsx";
  const config = ["ts", "js", "mts", "mjs"].map((type) => `vite.config.${type}`).find((file) => existsSync(file)) ?? "vite.config.ts";
  const postcss = "@tailwindcss/postcss" in listed;
  return { entry, config, postcss, tailwind: postcss || (existsSync(config) && readFileSync(config, "utf8").includes("@tailwindcss/vite")) };
}

/** What to change in a Vite app. A new one has no @/ alias, so the paths start from the file they go in. */
function viteSteps({ entry, config, tailwind }, dir) {
  const between = path.relative(path.dirname(entry), dir).split(path.sep).join("/");
  const from = between.startsWith(".") ? between : `./${between}`;
  return `${tailwind ? "" : `
In ${config}, at the top and in place of react():

  import tailwindcss from "@tailwindcss/vite";

  react(), tailwindcss()
`}
In ${entry}, after your index.css, and around <App />:

  import "${from}/styles.css";
  import { TahoeProvider } from "${from}/system/provider";

  <TahoeProvider>
    <App />
  </TahoeProvider>

In index.html, in <head> and in place of <body>:

  <link rel="stylesheet" href="${FONT}" />

  <body class="tahoeui">`;
}

function layoutSteps(dir) {
  const from = `@/${path.relative(dir.startsWith("src") ? "src" : ".", dir).split(path.sep).join("/")}`;
  return `
In your root layout, after your globals.css:

  import "${from}/styles.css";
  import { TahoeProvider } from "${from}/system/provider";

  <body className="tahoeui">
    <link rel="stylesheet" href="${FONT}" precedence="default" />
    <TahoeProvider>{children}</TahoeProvider>
  </body>`;
}

let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { dir: { type: "string" }, help: { type: "boolean", short: "h" } } });
} catch (error) {
  stop(`${error.message}\n\n${HELP}`);
}
const { values, positionals: [command, ...names] } = parsed;

if (values.help || !command) console.log(HELP);
else if (command === "list") {
  for (const [name, item] of Object.entries(items)) if (item.component) console.log(`${name.padEnd(16)}${item.description}`);
} else if (command === "init") {
  const dir = values.dir ?? defaultDir();
  const vite = viteApp();
  // In Vite, Tailwind runs through a plugin of the same version, which a new app does not have.
  const plugin = items.theme.packages.find((spec) => spec.startsWith("tailwindcss@")).replace("tailwindcss", "@tailwindcss/vite");
  add(["provider"], { dir, packages: vite && !vite.postcss ? [plugin] : [] });
  console.log(`${vite ? viteSteps(vite, dir) : layoutSteps(dir)}

The link loads Switzer, the typeface it is set in. To use another, set --tahoeui-font-sans on <html>.
Then add components: npx tahoeui add button`);
} else if (command === "add") {
  if (!names.length) stop("Say which components, as in npx tahoeui add button. npx tahoeui list names them all.");
  add(names, values);
} else if (command === "update") {
  // All at once: a component from one version can need shared files from the same version.
  const dir = values.dir ?? defaultDir();
  const added = Object.keys(items).filter((name) => items[name].files.some((file) => existsSync(path.join(dir, file))));
  if (!added.length) stop(`Tahoe UI is not in ${dir}. Run npx tahoeui init first.`);
  add(added, { dir }, true);
} else stop(`There is no command ${command}.\n\n${HELP}`);
