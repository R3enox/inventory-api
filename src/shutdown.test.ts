import { once } from "node:events";
import { createServer } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { expect, onTestFinished, test } from "vitest";
import { closeServer } from "./shutdown.js";

test("closes the server even when a client keeps a silent connection open", async () => {
  const server = createServer().listen(0);
  await once(server, "listening");
  const accepted = once(server, "connection");
  const client = connect((server.address() as AddressInfo).port);
  client.on("error", () => {});
  onTestFinished(() => {
    client.destroy();
  });
  await accepted;

  await closeServer(server, 50);

  expect(server.listening).toBe(false);
}, 2000);
