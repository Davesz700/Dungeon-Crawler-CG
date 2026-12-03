import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
    // WebGL em headless usa SwiftShader; Chrome recente exige opt-in explícito.
    "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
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
      const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timeout: ${method}`)); }, 30000);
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
  const pageFilter = process.argv.find((argument) => argument.startsWith("--page="))?.slice(7);
  const pages = ["browser.html", "inventory-browser.html", "combat-browser.html", "progression-browser.html?fast-reinforcements", "textures-browser.html", "textures-browser.html?uv-checker", "room-fog-browser.html", "sound-browser.html"]
    .filter((page) => !pageFilter || page.split("?")[0] === pageFilter);
  assert.ok(pages.length > 0, `Página de teste desconhecida: ${pageFilter}`);
  for (const page of pages) {
    console.log(`Verificando ${page}`);
    const url = `${baseUrl}tests/${page}`;
    await call("Page.navigate", { url }, sessionId);
    let outcome;
    for (let attempt = 0; attempt < 300; attempt++) {
      await delay(100);
      const { result } = await call("Runtime.evaluate", {
        expression: "JSON.stringify({url: location.href, status: document.querySelector('#result')?.dataset.status, text: document.querySelector('#result')?.textContent})",
        returnByValue: true,
      }, sessionId);
      outcome = JSON.parse(result.value ?? "{}");
      if (outcome.url === url && outcome.status) break;
    }
    assert.equal(outcome?.url, url, `Não abriu ${page}`);
    assert.equal(outcome?.status, "passed", outcome?.text ?? `Teste ${page} não concluiu.`);
    console.log(outcome.text);
  }
  if (process.argv.includes("--texture-screenshots")) {
    const directory = new URL("../../docs/entrega-04/img/", import.meta.url);
    await mkdir(directory, { recursive: true });
    await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const evaluate = async (expression) => {
      const response = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
      return response.result.value;
    };
    const open = async (checker) => {
      const url = `${baseUrl}tests/textures-browser.html${checker ? "?uv-checker" : ""}`;
      await call("Page.navigate", { url }, sessionId);
      for (let attempt = 0; attempt < 150; attempt++) {
        await delay(100);
        if (await evaluate(`location.href === ${JSON.stringify(url)} && document.querySelector('#result')?.dataset.status === 'passed' && !!window.textureEvidence`)) return;
      }
      throw new Error("Timeout ao preparar evidências de texturas");
    };
    const capture = async (name, view) => {
      await evaluate(`window.textureEvidence.show(${JSON.stringify(view)})`);
      const { data } = await call("Page.captureScreenshot", { format: "png" }, sessionId);
      await writeFile(new URL(name, directory), Buffer.from(data, "base64"));
    };
    await open(false);
    const summaries = { normal: await evaluate("window.textureEvidence.summary") };
    for (const [name, view] of [["01-cena-texturizada.png", "overview"], ["02-primeira-pessoa.png", "first-person"], ["03-personagens.png", "enemies"], ["04-piso.png", "floor"], ["05-parede.png", "wall"]]) await capture(name, view);
    for (const id of ["hemisphere", "directional", "point"]) await evaluate(`window.textureEvidence.light('${id}', false)`);
    await capture("07-luzes-desligadas.png", "enemies");
    for (const [id, name] of [["hemisphere", "08-hemisferica.png"], ["directional", "09-direcional.png"], ["point", "10-pontual.png"]]) {
      await evaluate(`window.textureEvidence.light('${id}', true)`);
      await capture(name, "enemies");
      await evaluate(`window.textureEvidence.light('${id}', false)`);
    }
    await open(true);
    summaries.checker = await evaluate("window.textureEvidence.summary");
    await capture("11-uv-personagens.png", "enemies");
    await capture("12-uv-piso.png", "floor");
    await capture("13-uv-parede.png", "wall");
    await writeFile(new URL("verificacao-texturas.json", directory), JSON.stringify(summaries, null, 2));
    console.log("Evidências de texturas salvas em docs/entrega-04/img/.");
  }
  if (process.argv.includes("--screenshots")) {
    // Captura a aplicação real, sem os substitutos usados pelo teste de integração.
    await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await call("Page.navigate", { url: baseUrl }, sessionId);
    const click = async (selector) => {
      for (let attempt = 0; attempt < 80; attempt++) {
        const { result } = await call("Runtime.evaluate", {
          expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`,
          returnByValue: true,
        }, sessionId);
        if (result.value) { await delay(200); return; }
        await delay(100);
      }
      throw new Error(`Controle não encontrado para captura: ${selector}`);
    };
    const directory = new URL("../../docs/entrega-03/img/", import.meta.url);
    await mkdir(directory, { recursive: true });
    const capture = async (name) => {
      await delay(200);
      const { data } = await call("Page.captureScreenshot", { format: "png" }, sessionId);
      await writeFile(new URL(name, directory), Buffer.from(data, "base64"));
    };
    await click('[data-action="play"]');
    await click('[data-action="confirm"]');
    await capture("01-primeira-pessoa.png");
    await click('[data-action="toggle-camera"]');
    await capture("02-visao-elevada.png");
    for (const id of ["hemisphere", "directional", "point"]) await click(`[data-light="${id}"] input`);
    await capture("03-luzes-desligadas.png");
    for (const [id, name] of [["hemisphere", "04-hemisferica.png"], ["directional", "05-direcional.png"], ["point", "06-pontual.png"]]) {
      await click(`[data-light="${id}"] input`);
      await capture(name);
      await click(`[data-light="${id}"] input`);
    }
    await click('[data-action="reset-lights"]');
    console.log("Capturas da aplicação salvas em docs/entrega-03/img/.");
  }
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
