import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { conditions } from "../transport.mjs";
const src = readFileSync("public/live.js", "utf8");
let calls = 0;
class Backup {
  open(method, url) {
    assert.equal(method, "POST");
    assert.equal(url, "/match-sync");
  }
  setRequestHeader() {}
  send(body) {
    calls++;
    this.response = { action: JSON.parse(body).action };
    this.onload();
  }
}
const request = runInNewContext(
  src.slice(
    src.indexOf("async function request"),
    src.indexOf("function showInvite"),
  ) + ";request",
  {
    fetch: async () => {
      throw Error("Network failed");
    },
    roomId: null,
    key: null,
    AbortController,
    setTimeout,
    clearTimeout,
    XMLHttpRequest: Backup,
  },
);
for (const action of ["panel", "planList", "planRead", "read"])
  assert.equal((await request(action)).action, action);
await assert.rejects(request("pick"), /confirm/);
assert.equal(calls, 4);
for (const query of [
  "city=x",
  "lat=91&lon=30",
  "lat=1&lon=200",
  "lat=NaN&lon=2",
])
  assert.equal(
    (await conditions("https://example.org/api/weather?" + query)).status,
    400,
  );
console.log("Read fallback, no duplicate writes and weather validation passed");
