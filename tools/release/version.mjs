import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const json = file => JSON.parse(read(file));
const version = read("VERSION").trim();
assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.[1-9]\d*)?$/);
const lock = json("package-lock.json");
assert.equal(lock.version, version, "lockfile version");
for (const dir of ["", "frontend"]) {
  const pkg = json(dir ? dir + "/package.json" : "package.json");
  assert.equal(pkg.version, version, pkg.name);
  assert.equal(lock.packages[dir].version, version, pkg.name + " lockfile");
  assert.equal(pkg.license, "Apache-2.0");
}
assert.equal(read("seshat-core-go/internal/buildinfo/version.go").match(/Version\s*= "([^"]+)"/)?.[1], version + "-dev", "Go build info");
assert.equal(read("seshat-lab-fastapi/app/__init__.py").match(/^__version__ = "([^"]+)"/m)?.[1], version, "Lab API");
const pep440 = version.replace("-rc.", "rc").replace("-alpha.", "a").replace("-beta.", "b");
assert.equal(read("seshat-lab-fastapi/pyproject.toml").match(/^version = "([^"]+)"/m)?.[1], pep440, "Lab package");
assert.equal(read("CHANGELOG.md").match(/^## (\d[^\s]*)/m)?.[1], version, "first changelog version");
console.log("Checked Seshat " + version + " across npm, Go, Lab and changelog.");
export default version;
