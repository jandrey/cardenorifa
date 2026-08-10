import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const profile = await mkdtemp(join(tmpdir(), "caderno-e2e-"));
const port = 9333;
const testName = "Cliente Teste Codex";
const testPhone = "11987654321";
const database = neon(process.env.DATABASE_URL);
const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function retry(fn, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try { const value = await fn(); if (value) return value; } catch {}
    await sleep(150);
  }
  throw new Error("Tempo esgotado na verificação do navegador.");
}

let socket;
let cdp;
let testRaffleId = "";
try {
  await retry(() => fetch(`http://127.0.0.1:${port}/json/version`).then((response) => response.ok));
  const target = await fetch(`http://127.0.0.1:${port}/json/new?http://127.0.0.1:3000`, { method: "PUT" }).then((response) => response.json());
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });

  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    if (message.method === "Page.javascriptDialogOpening") void cdp("Page.handleJavaScriptDialog", { accept: true });
    if (message.method === "Runtime.exceptionThrown") console.error("BROWSER_EXCEPTION", message.params.exceptionDetails.text, message.params.exceptionDetails.exception?.description ?? "");
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") console.error("BROWSER_CONSOLE", message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
  });
  cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id; pending.set(requestId, { resolve, reject }); socket.send(JSON.stringify({ id: requestId, method, params }));
  });
  const evaluate = async (expression) => (await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  const waitFor = (expression) => retry(() => evaluate(expression));
  const capture = async (name, width, height, mobile = false) => {
    if (!process.env.E2E_CAPTURE_DIR) return;
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await sleep(250);
    const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await mkdir(process.env.E2E_CAPTURE_DIR, { recursive: true });
    await writeFile(join(process.env.E2E_CAPTURE_DIR, name), Buffer.from(data, "base64"));
  };
  const click = async (selector) => {
    const { root } = await cdp("DOM.getDocument");
    const { nodeId } = await cdp("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { model } = await cdp("DOM.getBoxModel", { nodeId });
    const x = (model.content[0] + model.content[4]) / 2;
    const y = (model.content[1] + model.content[5]) / 2;
    await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  };

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Page.navigate", { url: "http://127.0.0.1:3000" });
  await waitFor("document.readyState === 'complete' && location.pathname === '/login'");
  if (!(await evaluate("document.body.innerText.toLowerCase().includes('administrativa')"))) throw new Error(`Tela de login não carregou: ${await evaluate("document.body.innerText.slice(0,300)")}`);

  await evaluate(`(() => { const f=document.querySelector('.login-form'); f.username.value='admin'; f.password.value='Rifa@2026!'; f.requestSubmit(); return true; })()`);
  try {
    await waitFor("location.pathname === '/' && document.body.innerText.includes('CARTELA')");
  } catch (error) {
    throw new Error(`Login não concluiu em ${await evaluate("location.pathname")}: ${await evaluate("document.body.innerText.slice(0,500)")}`, { cause: error });
  }
  await sleep(1200);
  await capture("dashboard-desktop.png", 1280, 900);
  await capture("dashboard-mobile.png", 390, 844, true);
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await click(".raffle-shortcuts button:last-child");
  await waitFor("new URLSearchParams(location.search).has('rifa')");
  testRaffleId = await evaluate("new URLSearchParams(location.search).get('rifa')");
  await waitFor("document.body.innerText.includes('CARTELA')");
  await click('button[aria-label="Participantes"]');
  await waitFor("document.querySelector('.sheet.open .customer-form') !== null");
  await evaluate(`(() => { const f=document.querySelector('.sheet.open .customer-form'); f.name.value='${testName}'; f.phone.value='${testPhone}'; f.notes.value='Participante recorrente'; f.requestSubmit(); return true; })()`);
  await waitFor(`document.body.innerText.includes('${testName}')`);

  await click(".sheet.open .icon-button");
  await waitFor("document.querySelector('.scrim') === null");
  await click(".quick-sale .customer-combobox-input input");
  await waitFor(`[...document.querySelectorAll('.quick-sale .customer-combobox-menu button')].some(button => button.textContent.includes('${testName}'))`);
  await evaluate(`(() => { const customer=[...document.querySelectorAll('.quick-sale .customer-combobox-menu button')].find(button=>button.textContent.includes('${testName}')); customer.click(); const n=document.querySelector('.quick-sale input[inputmode=numeric]'); n.value='25'; n.dispatchEvent(new Event('input',{bubbles:true})); n.dispatchEvent(new Event('change',{bubbles:true})); return true; })()`);
  await sleep(250);
  await click(".quick-fields > button");
  await waitFor(`document.body.innerText.includes('${testName}')`);
  await cdp("Page.reload", { ignoreCache: true });
  await waitFor(`document.readyState === 'complete' && document.body.innerText.includes('${testName}')`);

  await click(".raffle-shortcuts button:first-child");
  await waitFor("document.querySelector('.sheet.open .raffle-list') !== null");
  await evaluate(`document.querySelector('.sheet.open [data-raffle-id="${testRaffleId}"] .raffle-delete').click(); true`);
  await waitFor("document.querySelector('.confirm-dialog[open]') !== null");
  await click(".confirm-dialog-actions .danger");
  await sleep(1200);
  const [deleteCheck] = await database.query("select exists(select 1 from raffles where id = $1) as exists", [testRaffleId]);
  if (deleteCheck.exists) throw new Error("A rifa temporária não foi excluída pela interface.");
  await waitFor(`document.querySelector('[data-raffle-id="${testRaffleId}"]') === null`);

  console.log(JSON.stringify({ anonymousRedirect: true, login: true, customerPersistence: true, ticketCustomerReuse: true, raffleList: true, raffleDelete: true }));
} finally {
  socket?.close();
  chrome.kill();
  if (testRaffleId) await database.query("delete from raffles where id = $1", [testRaffleId]);
  await database.query("delete from tickets where buyer_name = $1", [testName]);
  await database.query("delete from customers where phone = $1", [testPhone]);
  await rm(profile, { recursive: true, force: true });
}
