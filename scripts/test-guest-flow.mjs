// Run after "npm run build". All provider traffic is redirected to a loopback fixture.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { crc32 } from "node:zlib";
import { setTimeout as wait } from "node:timers/promises";

const objects = new Map();
const studentId = "00000000-0000-4000-a000-000000000002";
let task;
let generationCalls = 0;
let imageCalls = 0;
const prompts = [];
const edits = [];
const rules = ["避开陨石", "收集星星", "加速飞行", "到达空间站"];
const brief = { mode: "rules", name: "星星探险", rules, prompt: "" };
const samplePng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
const changedPng = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAO0lEQVR4nO3RQREAMAjEwKPm665GMFEJ4cMvK+CYCXVfZ9NZXY8HBvwBMhEyETIRMhEyETIRMhEyUcgH1OACgKNBZ48AAAAASUVORK5CYII=";
const reference = "data:image/png;base64," + samplePng;
const change = { ...brief, mode: "edit", reference, prompt: "背景改成蓝色" };
const bucketPath = "/storage/v1/object/";
const provider = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString();
  function json(status, data) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  }
  if (url.pathname === "/auth/v1/user") {
    if (req.headers.authorization !== "Bearer fixture-student") return json(401, { message: "Invalid session" });
    json(200, { id: studentId, role: "authenticated" });
  } else if (url.pathname === "/rest/v1/student_tasks") {
    const params = url.searchParams;
    if (req.method === "POST") {
      const row = JSON.parse(body);
      assert.equal(row.user_id, studentId);
      assert.equal(row.task_id, "1-1");
      task = { id: "sample-task", ...row };
      res.writeHead(201); res.end();
      return;
    }
    assert.equal(params.get("user_id"), "eq." + studentId);
    if (req.method === "PATCH") {
      assert.equal(params.get("updated_at"), "eq." + task.updated_at);
      task = { ...task, ...JSON.parse(body) };
      json(200, req.headers.accept.includes("object") ? { id: task.id } : [{ id: task.id }]);
    } else {
      assert.equal(params.get("task_id"), "eq.1-1");
      json(200, task ? [task] : []);
    }
  } else if (url.pathname === "/v1/chat/completions") {
    generationCalls++;
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end('data: {"choices":[{"delta":{"content":"synthetic result"}}]}\n\ndata: [DONE]\n\n');
  } else if (url.pathname === "/v1/images/generations") {
    const image = JSON.parse(body);
    assert.equal(image.n, 1);
    assert.equal(image.output_format, "png");
    assert.equal(image.size, "1024x1024");
    prompts.push(image.prompt);
    imageCalls++;
    json(200, { data: [{ b64_json: samplePng }] });
  } else if (url.pathname === "/v1/images/edits") {
    const form = await new Response(Buffer.concat(chunks), { headers: { "Content-Type": req.headers["content-type"] } }).formData();
    const file = form.get("image") || form.get("image[]");
    edits.push({ prompt: form.get("prompt"), reference: Buffer.from(await file.arrayBuffer()).toString("base64") });
    imageCalls++;
    json(200, { data: [{ b64_json: changedPng }] });
  } else if (url.pathname === bucketPath + "list/vibe-guest-access") {
    const { prefix, search = "", limit = 100 } = JSON.parse(body);
    const entries = [...objects].filter(([key]) => key.startsWith(prefix + "/"))
      .map(([key, value]) => ({ name: key.slice(prefix.length + 1), created_at: value.created }))
      .filter(row => !row.name.includes("/") && row.name.includes(search)).sort((a,b) => b.name.localeCompare(a.name));
    json(200, entries.slice(0, limit));
  } else if (url.pathname.startsWith(bucketPath)) {
    const path = url.pathname.slice(bucketPath.length).replace(/^authenticated\//, "").replace(/^vibe-guest-access\/?/, "");
    if (req.method === "POST") {
      if (objects.has(path)) return json(409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
      objects.set(path, { body, created: new Date().toISOString() });
      json(200, { Key: path });
    } else if (req.method === "GET" && objects.has(path)) {
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(objects.get(path).body);
    } else if (req.method === "DELETE") {
      for (const key of JSON.parse(body).prefixes) objects.delete(key);
      json(200, []);
    } else json(404, { statusCode: "404", message: "Object not found" });
  } else json(404, {});
});
provider.listen(0, "127.0.0.1");
await once(provider, "listening");
const fixture = "http://127.0.0.1:" + provider.address().port;
const temp = await mkdtemp(join(tmpdir(), "vibe-guest-test-"));
const preload = join(temp, "loopback.cjs");
await writeFile(preload, [
  "const nativeFetch = global.fetch;",
  "global.fetch = (input, init) => {",
  "  const u = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);",
  "  if (['/storage/v1/', '/auth/v1/', '/rest/v1/'].some(p => u.pathname.startsWith(p)) || u.hostname === 'api.openai.com') return nativeFetch(" + JSON.stringify(fixture) + " + u.pathname + u.search, init);",
  "  if (!['127.0.0.1','localhost'].includes(u.hostname)) throw Error('External access disabled in guest test');",
  "  return nativeFetch(input, init);",
  "};",
].join("\n"));
const port = process.env.GUEST_TEST_PORT || "5287";
const base = "http://127.0.0.1:" + port;
const app = spawn(process.execPath, ["--require", preload, resolve("node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", port],
  { stdio: "pipe", env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: fixture, NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only",
    SUPABASE_SERVICE_ROLE_KEY: randomBytes(32).toString("hex"), OPENAI_API_KEY: "test-only", DEEPSEEK_API_KEY: "test-only",
    GUEST_SESSION_SECRET: randomBytes(32).toString("hex"), NEXT_TELEMETRY_DISABLED: "1" } });
let diagnostics = "";
app.stdout.on("data", x => { diagnostics = (diagnostics + x).slice(-2500); });
app.stderr.on("data", x => { diagnostics = (diagnostics + x).slice(-2500); });
const post = (path, body, cookie = "") => fetch(base + path, { method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body) });
const auth = (mode, password = "sample-password") => post("/api/guest/auth", { mode, username: "sample_guest", password });
const chat = cookie => post("/api/guest/chat", { currentCode: "", generate: true, messages: [{ role: "user", content: "示例游戏" }] }, cookie);
try {
  let ready = false;
  for (let i = 0; i < 80 && app.exitCode === null; i++) {
    try { if ((await fetch(base + "/login")).ok && diagnostics.includes("Ready")) { ready = true; break; } } catch {}
    await wait(150);
  }
  assert.ok(ready, "Isolated Next server did not start: " + diagnostics);
  assert.equal((await fetch(base + "/guest", { redirect: "manual" })).status, 307);
  assert.equal((await chat("")).status, 401);
  assert.equal((await auth("register")).status, 200);
  assert.equal((await auth("register")).status, 409);
  assert.equal((await auth("login", "wrong-password")).status, 401);
  const login = await auth("login");
  assert.equal(login.status, 200);
  const header = login.headers.get("set-cookie");
  assert.match(header, /HttpOnly/i);
  const cookie = header.split(";")[0];
  assert.equal((await fetch(base + "/guest", { headers: { Cookie: cookie } })).status, 200);
  const guestId = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)).split(".")[0];
  const image = (prompt, workspace = guestId, session = cookie) => fetch(base + "/api/guest/image", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: session, "X-Guest-Workspace": workspace },
    body: JSON.stringify(typeof prompt === "string" ? { prompt } : prompt),
  });
  assert.equal((await image("星空", guestId, "")).status, 401);
  assert.equal((await image("星空", "another-workspace")).status, 409);
  assert.equal((await image(" ")).status, 400);
  assert.equal((await image("星".repeat(1001))).status, 400);
  for (const invalid of [{ ...brief, rules: [" "] }, { ...brief, name: "" }, { ...change, reference: undefined }, { ...change, reference: "data:image/png;base64,YmFk" }]) {
    assert.equal((await image(invalid)).status, 400);
  }
  assert.equal(imageCalls, 0);
  const artResults = await Promise.all([image(brief), image(brief)]);
  assert.deepEqual(artResults.map(r => r.status).sort(), [200, 429]);
  const png = artResults.find(r => r.ok);
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await png.arrayBuffer()), Buffer.from(samplePng, "base64"));
  const expectedBrief = [brief.name, ...rules.map((rule, i) => `${i + 1}. ${rule}`)];
  for (const text of expectedBrief) assert.ok(prompts[0].includes(text));
  assert.equal((await image(change)).status, 429);
  for (let n = 1; n <= 5; n++) {
    for (const [key, value] of objects) if (key.includes("image-account-")) value.created = new Date(Date.now() - 65000).toISOString();
    const response = await image(n === 1 || n === 5 ? change : "游戏画面");
    assert.equal(response.status, n === 5 ? 429 : 200);
    if (n === 1) assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(changedPng, "base64"));
  }
  assert.equal(imageCalls, 5);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].reference, samplePng);
  for (const text of [change.prompt, ...expectedBrief]) assert.ok(edits[0].prompt.includes(text));
  const simultaneous = await Promise.all([chat(cookie), chat(cookie)]);
  assert.deepEqual(simultaneous.map(x => x.status).sort(), [200, 429]);
  for (const response of simultaneous) await response.text();
  assert.equal(generationCalls, 1);
  for (let i = 1; i < 5; i++) {
    for (const [key, value] of objects) if (key.includes("generation-account-")) value.created = new Date(Date.now() - 65000).toISOString();
    const response = await chat(cookie); assert.equal(response.status, 200); await response.text();
  }
  for (const [key, value] of objects) if (key.includes("generation-account-")) value.created = new Date(Date.now() - 65000).toISOString();
  assert.equal((await chat(cookie)).status, 429);
  assert.equal(generationCalls, 5);
  assert.equal([...objects.keys()].filter(k => k.includes("generation-site-")).length, 10);
  const siteFirst = [...objects.keys()].find(k => k.includes("generation-site-"));
  for (let n = 6; n <= 60; n++) objects.set(siteFirst.slice(0,-9) + String(n).padStart(4,"0") + ".json", {body:"{}",created:new Date().toISOString()});
  const second = await post("/api/guest/auth", {mode:"register",username:"second_guest",password:"sample-password"});
  const rejected = await chat(second.headers.get("set-cookie").split(";")[0]);
  assert.equal(rejected.status,429); assert.match((await rejected.json()).error,/本站/); assert.equal(generationCalls,5);
  const logout = await fetch(base + "/api/guest/auth", { method: "DELETE", headers: { Cookie: cookie } });
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/i);
  const student = { Authorization: "Bearer fixture-student" };
  async function studentImage(input) {
    const res = await fetch(base + "/api/ai/generate-image", { method: "POST", headers: {
      ...student, Accept: "image/png", "Content-Type": "application/json",
    }, body: JSON.stringify(input) });
    assert.equal(res.status, 200);
    return Buffer.from(await res.arrayBuffer());
  }
  async function save(bytes, prompt) {
    const form = new FormData();
    form.set("design", JSON.stringify({ name: brief.name, rules, gameType: "迷宫", seconds: 30, prompt }));
    form.set("image", new Blob([bytes], { type: "image/png" }), "scene.png");
    const res = await fetch(base + "/api/student/tasks", { method: "POST", headers: student, body: form });
    assert.equal(res.status, 200, await res.text());
  }
  const original = await studentImage(brief);
  assert.deepEqual(original, Buffer.from(samplePng, "base64"));
  await save(original, brief.name);
  const edited = await studentImage(change);
  assert.equal(edits.at(-1).reference, samplePng);
  // Insert a valid PNG text chunk before IEND to exceed the old history size limit.
  const note = Buffer.from("tEXtComment\0" + "x".repeat(15000));
  const size = Buffer.alloc(4), checksum = Buffer.alloc(4);
  size.writeUInt32BE(note.length - 4); checksum.writeUInt32BE(crc32(note));
  const largerImage = Buffer.concat([edited.subarray(0, -12), size, note, checksum, edited.subarray(-12)]);
  await save(largerImage, change.prompt);
  await save(original, brief.name);
  const read = await fetch(base + "/api/student/tasks?task_id=1-1", { headers: student });
  const [restored] = await read.json();
  assert.deepEqual(restored.game_rules, rules);
  assert.equal(restored.design_image, reference);
  const history = JSON.parse(restored.design_reason).image_history;
  assert.deepEqual(history.map(entry => entry.prompt), [brief.name, change.prompt]);
  assert.equal(history[1].url, "data:image/png;base64," + largerImage.toString("base64"));
  console.log("Guest quotas, rule generation, reference image edits and student artwork history passed.");
} finally {
  if (app.exitCode === null) { const closed = once(app, "exit"); app.kill(); await closed; }
  provider.closeAllConnections(); provider.close(); await rm(temp, { recursive: true, force: true });
}
