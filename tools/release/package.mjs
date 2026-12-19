import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import version from "./version.mjs";

const read = file => readFileSync(file, "utf8").replaceAll("\r\n","\n");
const run = (cmd, ...args) => execFileSync(cmd, args, {encoding:"utf8", windowsHide:true}).trim();
const git = (...args) => run("git", ...args);
const sha = path => createHash("sha256").update(readFileSync(path)).digest("hex");
// Use the same toolchain for cross-compilation, build metadata and gzip.
const toolchain = "go" + read("tools/release/.go-version").trim();
assert.match(toolchain, /^go1\.\d+\.\d+$/);
const goEnv = {
  ...process.env, GOTOOLCHAIN: toolchain, GOENV: "off", GOWORK: "off",
  GOFLAGS: "", GOEXPERIMENT: "", GOAMD64: "v1", CGO_ENABLED: "0",
};
delete goEnv.GOOS;
delete goEnv.GOARCH;
const go = (...args) => execFileSync("go", args, {
  env: goEnv, encoding: "utf8", windowsHide: true,
}).trim();
const commit = git("rev-parse","HEAD");
const rehearsal = process.argv[2] === "--rehearse";
assert.equal(process.argv.length, 3, "Provide one exact tag or --rehearse");
const tag = rehearsal ? "v" + version + (version.includes("-") ? "." : "-") + "trial." + commit.slice(0,12) : process.argv[2];
if (!rehearsal) {
  assert.equal(tag, "v" + version, "Release tag must match VERSION exactly");
  assert.equal(git("rev-parse", "refs/tags/" + tag + "^{commit}"), commit);
}
assert.equal(git("status","--porcelain"), "", "Release requires a clean checkout");
assert.equal(go("env", "GOVERSION"), toolchain, "Wrong release Go toolchain");
console.log("Packaging with " + toolchain);
const built = new Date(Number(git("log","-1","--format=%ct"))*1000).toISOString();
const pkg = "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/buildinfo.";
const flags = ["Version="+tag,"Commit="+commit,"Built="+built].map(s=>"-X "+pkg+s).join(" ");
const out = resolve(rehearsal ? ".cache/candidates" : "artifacts", tag);
mkdirSync(out,{recursive:true});
const archives = [];
for (const os of ["linux","windows"]) {
  const name = "seshat-"+tag+"-"+os+"-amd64";
  const dir = join(out,name);
  mkdirSync(dir,{recursive:true});
  const exe = os === "windows" ? "seshat.exe" : "seshat";
  const file = join(dir,exe);
  const assets = {"seshat.yaml":"tools/release/minimal.yaml","events.yaml":"examples/events.yaml",
    "QUICKSTART.md":"tools/release/QUICKSTART.md",LICENSE:"LICENSE"};
  if (os === "linux") Object.assign(assets,{"install.sh":"tools/release/install.sh","rollback.sh":"tools/release/rollback.sh"});
  const names = [exe,"TAG","sbom.json",...Object.keys(assets)];
  assert.ok(readdirSync(dir).every(n => names.includes(n) || n==="SHA256SUMS"), "Unexpected file in package");
  execFileSync("go",["build","-p","2","-trimpath","-buildvcs=false","-ldflags",flags,"-o",file,"./cmd/seshat"],{
    cwd:"seshat-core-go",env:{...goEnv,GOOS:os,GOARCH:"amd64"},stdio:"inherit", windowsHide:true
  });
  const put = (n,body) => writeFileSync(join(dir,n),body);
  for(const [n,path] of Object.entries(assets)) put(n,read(path));
  put("TAG",tag+"\n");
  const info = go("version","-m",file);
  assert.equal(info.split("\n")[0].split(" ").at(-1), toolchain, "Unexpected compiler");
  const deps = info.split("\n").map(line=>line.trim().split("\t")).filter(parts=>parts[0]==="dep");
  const components = deps.map(([,name,version])=>({type:"library",name,version}));
  components.push({type:"library",name:"Go standard library",version:toolchain});
  put("sbom.json",JSON.stringify({bomFormat:"CycloneDX",specVersion:"1.5",version:1,
    metadata:{timestamp:built,component:{type:"application",name,version:tag,hashes:[{alg:"SHA-256",content:sha(file)}],
      properties:[{name:"git.commit",value:commit}]}},components},null,2)+"\n");
  put("SHA256SUMS",names.sort().map(n=>sha(join(dir,n))+"  "+n+"\n").join(""));
  const archive = name + ".tar.gz";
  go("run","./tools/release/archive.go",dir,join(out,archive));
  archives.push(sha(join(out,archive))+"  "+archive);
}
writeFileSync(join(out,"SHA256SUMS"),archives.join("\n")+"\n");
console.log(archives.join("\n"));
if (rehearsal) {
  const python = process.env.PYTHON || (process.platform === "win32" ? "py" : "python3");
  execFileSync(python, ["tools/release/check.py", out, "--commit", commit], {stdio:"inherit", windowsHide:true});
  console.log("Verified local candidate in " + out);
}
