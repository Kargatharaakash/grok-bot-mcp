// Turning the service's EnsureSandBox answer into a gateway. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gatewayFromBox, buildGatewayRequest } from "../server.mjs";

test("uses the short-lived credential when there is one", () => {
  const gw = gatewayFromBox({
    gatewayUrl: "https://box.test/", gatewayToken: "tok", gatewayPortToken: "port",
    gatewayCredential: "cred", gatewayCredentialExpiresAtMs: "5000", credentialsRefreshAfterSeconds: 60
  }, 1000);
  assert.equal(gw.staleAt, 61000);
  const { url, headers } = buildGatewayRequest(gw, "listAgents");
  assert.equal(url, "https://box.test/api/listAgents");
  assert.equal(headers.Authorization, "Bearer cred");
  assert.equal(headers["x-sand-gateway-token"], "tok");
  assert.equal(headers["x-anyrun-port-token"], "port");
});

test("falls back to the gateway token", () => {
  const gw = gatewayFromBox({ gatewayUrl: "https://box.test", gatewayToken: "tok", networkToken: "net" }, 0);
  assert.equal(gw.token, "tok");
  assert.equal(gw.headers["x-anyrun-network-token"], "net");
  assert.equal(gw.staleAt, 300000);
});

test("returns null without an address", () => assert.equal(gatewayFromBox({}), null));
