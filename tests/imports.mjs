import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import ExcelJS from "../public/excel.js";
const source = readFileSync("public/features.js", "utf8");
let result;
const ctx = {
  ExcelJS,
  window: { ExcelJS },
  captains: ["Dariya", "Mishra"],
  teams: ["Prime Dariya", "Prime Mishra"],
  state: { regulars: ["Kai"] },
  show: () => {},
  esc: (v) => String(v),
  DataView,
};
runInNewContext(
  source.slice(0, source.indexOf("const newDay")) +
    source.slice(
      source.indexOf("let excelLoading"),
      source.indexOf("function validBackup"),
    ) +
    ";this.rows=()=>pending",
  ctx,
);
async function load(rows) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Players").addRows(rows);
  const bytes = await book.xlsx.writeBuffer();
  await ctx.importSheet({
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  });
  return JSON.parse(JSON.stringify(ctx.rows()));
}
result = await load([
  ["Team list"],
  ["Playing", "Player Name", "Role"],
  ["No", "Ali", "Batter"],
  ["Yes", "kai"],
  ["Yes", "Ali"],
  ["Yes", "Prime Dariya"],
]);
assert.equal(result.length, 2);
assert.equal(result[0].playing, false);
assert.equal(result[1].name, "Kai");
assert.equal((await load([["A"], ["B"]])).length, 2);
await assert.rejects(
  load([
    ["Name", "Playing"],
    ["Sam", "unknown"],
  ]),
);
await assert.rejects(
  ctx.importSheet({ arrayBuffer: async () => new ArrayBuffer(5) }),
);
ctx.pastePlayers("Name\tPlaying\nSam\tNo\nNew\tYes");
assert.equal(ctx.rows()[1].playing, true);
assert.equal(ctx.rows()[0].playing, false);
console.log(
  "Excel workbooks, duplicate detection, attendance and pasted columns passed",
);
