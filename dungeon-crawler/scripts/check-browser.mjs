import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// Usa Chrome DevTools e o WebSocket nativo do Node, sem dependências adicionais.
const profile = await mkdtemp(join(tmpdir(), "dungeon-core-check-"));
let server;
let browser;
let socket;
let logs = "";

// CHROME_PATH tem prioridade; senão, caminhos padrão do Windows/macOS, ou google-chrome no PATH.
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.platform === "win32" && join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Google/Chrome/Application/chrome.exe"),
    process.platform === "win32" && join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Google/Chrome/Application/chrome.exe"),
    process.platform === "win32" && process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
    process.platform === "darwin" && "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  return candidates.find((path) => path && existsSync(path)) ?? "google-chrome";
}

function waitForOutput(child, pattern) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timeout ao iniciar processo. ${logs}`)), 15000);
    const onData = (chunk) => {
      logs += chunk;
      // Remove códigos de cor ANSI, que o Vite pode inserir no meio da URL.
      const match = String(chunk).replace(/\x1b\[[0-9;]*m/g, "").match(pattern);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("error", (error) => { clearTimeout(timeout); reject(error); });
    child.once("exit", (code) => { clearTimeout(timeout); reject(new Error(`Processo encerrou (${code}). ${logs}`)); });
  });
}

try {
  server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5174", "--strictPort"]);
  const baseUrl = await waitForOutput(server, /(http:\/\/127\.0\.0\.1:\d+\/)/);
  browser = spawn(findChrome(), [
    "--headless", "--disable-gpu", "--disable-background-networking",
    `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
  ]);
  const endpoint = await waitForOutput(browser, /DevTools listening on (ws:\/\/\S+)/);
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    const callback = pending.get(message.id);
    if (callback) { pending.delete(message.id); callback(message); }
  });
  function call(method, params = {}, sessionId) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timeout: ${method}`)); }, 10000);
      pending.set(id, (message) => {
        clearTimeout(timeout);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  const { targetId } = await call("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
  await call("Page.enable", {}, sessionId);
  await call("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  await call("Page.navigate", { url: `${baseUrl}tests/browser.html` }, sessionId);
  let outcome;
  for (let attempt = 0; attempt < 100; attempt++) {
    await delay(100);
    const { result } = await call("Runtime.evaluate", {
      expression: "JSON.stringify({status: document.querySelector('#result')?.dataset.status, text: document.querySelector('#result')?.textContent})",
      returnByValue: true,
    }, sessionId);
    outcome = JSON.parse(result.value ?? "{}");
    if (outcome.status) break;
  }
  assert.equal(outcome?.status, "passed", outcome?.text ?? "Teste não concluiu.");
  console.log(outcome.text);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  socket?.close();
  const children = [browser, server].filter(Boolean);
  await Promise.all(children.map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once("exit", resolve);
    child.kill("SIGTERM");
  })));
  // Subprocessos do Chrome podem terminar de gravar o perfil após o processo pai.
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
