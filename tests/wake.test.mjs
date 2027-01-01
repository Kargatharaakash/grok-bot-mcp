// The bot computer answers 417 while asleep. callGateway must wake it and retry. No network.
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const home = mkdtempSync(join(tmpdir(), "grok-wake-"));
process.env.HOME = home;
delete process.env.GROKBOT_GATEWAY_URL;
const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${part({ alg: "none" })}.${part({ sub: "test|user", exp: 4102444800 })}.c2ln`;
mkdirSync(join(home, ".gbm"));
writeFileSync(join(home, ".gbm", "accounts.json"), JSON.stringify({ main: { accessToken: jwt, refreshToken: "test" } }));
const { callGateway } = await import("../server.mjs");

let wakes, sent, waits, answers;
const realTimeout = globalThis.setTimeout;
beforeEach(() => {
  wakes = 0; sent = []; waits = [];
  globalThis.setTimeout = (fn, ms, ...a) => { waits.push(ms); return realTimeout(fn, 0, ...a); };
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("EnsureSandBox")) {
      wakes++;
      return Response.json({ gatewayUrl: "https://box.test", gatewayToken: "t", credentialsRefreshAfterSeconds: 30000 });
    }
    sent.push(JSON.parse(init.body));
    const status = answers.length > 1 ? answers.shift() : answers[0];
    return status === 200 ? Response.json({ ok: true }) : new Response("", { status });
  };
});
after(() => { globalThis.setTimeout = realTimeout; rmSync(home, { recursive: true, force: true }); });

test("wakes a sleeping computer and retries the same message", async () => {
  answers = [417, 417, 200];
  const body = { agentId: "a", prompt: "hi", clientNonce: "n1" };
  assert.deepEqual(await callGateway("sendPrompt", body), { ok: true });
  assert.deepEqual(sent, [body, body, body]);
  assert.ok(wakes >= 2);
  assert.deepEqual(waits.filter((w) => w === 1000 || w === 4000), [1000, 4000]);
});

test("stops after three wake-ups with a clear message", async () => {
  answers = [417];
  await assert.rejects(callGateway("listAgents"), /asleep and did not wake up/);
  assert.equal(sent.length, 4);
});

test("does not retry other errors", async () => {
  answers = [500];
  await assert.rejects(callGateway("sendPrompt", {}), /sendPrompt: 500/);
  assert.equal(sent.length, 1);
});
