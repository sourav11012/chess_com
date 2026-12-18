const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");

async function startFixture(t, failService, install = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chess startup "));
  const backend = path.join(root, "backend");
  const frontend = path.join(root, "frontend");
  fs.mkdirSync(path.join(backend, "node_modules/express"), { recursive: true });
  fs.mkdirSync(path.join(frontend, "node_modules/react-scripts/scripts"), { recursive: true });
  fs.mkdirSync(path.join(frontend, "node_modules/.bin"), { recursive: true });
  fs.writeFileSync(path.join(frontend, "node_modules/.bin/react-scripts"), '#!/bin/sh\nexec node node_modules/react-scripts/scripts/start.js\n', { mode: 0o755 });
  fs.writeFileSync(path.join(backend, "node_modules/express/package.json"), "{}");
  fs.copyFileSync(path.join(__dirname, "start.sh"), path.join(root, "start.sh"));
  const service = `
    const fs = require("node:fs");
    const path = require("node:path");
    const name = path.basename(process.cwd());
    fs.writeFileSync("started", JSON.stringify({ port: process.env.PORT, browser: process.env.BROWSER, pid: process.pid }));
    process.on("SIGTERM", () => { fs.writeFileSync("stopped", ""); process.exit(0); });
    setInterval(() => {}, 1000);
    if (process.env.FAIL_SERVICE === name) {
      const timer = setInterval(() => {
        if (fs.existsSync(path.join("..", name === "backend" ? "frontend" : "backend", "started"))) {
          clearInterval(timer);
          process.exit(7);
        }
      }, 20);
    }
  `;
  fs.writeFileSync(path.join(backend, "server.js"), service);
  fs.writeFileSync(path.join(frontend, "node_modules/react-scripts/scripts/start.js"), service);
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  if (install) {
    fs.unlinkSync(path.join(backend, "node_modules/express/package.json"));
    fs.unlinkSync(path.join(frontend, "node_modules/.bin/react-scripts"));
  }
  const installer = `#!${process.execPath}
    const fs = require("node:fs");
    const path = require("node:path");
    const name = path.basename(process.argv[1]);
    fs.writeFileSync("installed", JSON.stringify(process.argv.slice(2)));
    if (name === "npm") fs.writeFileSync("node_modules/express/package.json", "{}");
    else fs.writeFileSync("node_modules/.bin/react-scripts", '#!/bin/sh\\nexec node node_modules/react-scripts/scripts/start.js\\n', { mode: 0o755 });
  `;
  for (const name of ["npm", "pnpm"]) fs.writeFileSync(path.join(bin, name), installer, { mode: 0o755 });
  const child = spawn("bash", [path.join(root, "start.sh")], {
    cwd: os.tmpdir(),
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAIL_SERVICE: failService || "", PORT: "9999", BROWSER: "chrome" },
    stdio: "ignore",
  });
  const exited = once(child, "exit");
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await exited;
    for (const dir of [backend, frontend]) {
      if (fs.existsSync(path.join(dir, "started"))) {
        const { pid } = JSON.parse(fs.readFileSync(path.join(dir, "started")));
        try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { child, exited, backend, frontend };
}

for (const install of [false, true]) {
  test(`starts from another directory and stops both services (${install ? "first install" : "existing dependencies"})`, { timeout: 10000 }, async t => {
    const { child, exited, backend, frontend } = await startFixture(t, null, install);
    for (let attempt = 0; attempt < 100; attempt++) {
      if ([backend, frontend].every(dir => fs.existsSync(path.join(dir, "started")))) break;
      await delay(20);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(backend, "started"))).port, "3000");
    const app = JSON.parse(fs.readFileSync(path.join(frontend, "started")));
    assert.equal(app.port, "3001");
    assert.equal(app.browser, "none");
    if (install) {
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(backend, "installed"))), ["ci"]);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(frontend, "installed"))), ["install", "--frozen-lockfile"]);
    } else {
      assert.ok(!fs.existsSync(path.join(backend, "installed")));
      assert.ok(!fs.existsSync(path.join(frontend, "installed")));
    }
    child.kill(install ? "SIGINT" : "SIGTERM");
    assert.deepEqual(await exited, [install ? 130 : 143, null]);
    assert.ok(fs.existsSync(path.join(backend, "stopped")));
    assert.ok(fs.existsSync(path.join(frontend, "stopped")));
  });
}

for (const name of ["backend", "frontend"]) {
  test(`stops the other service and preserves ${name}'s failure status`, { timeout: 10000 }, async t => {
    const { exited, backend, frontend } = await startFixture(t, name);
    assert.deepEqual(await exited, [7, null]);
    assert.ok(fs.existsSync(path.join(name === "backend" ? frontend : backend, "stopped")));
  });
}
