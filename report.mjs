import { DuckDBInstance } from "@duckdb/node-api";
import { readFile, stat } from "node:fs/promises";
export async function report(history) {
  if (
    !Array.isArray(history) ||
    history.some(
      (h) => !["Prime Dariya", "Prime Mishra", "Tie"].includes(h?.winner),
    )
  )
    throw Error("Invalid match history");
  const db = await DuckDBInstance.create(":memory:", {
    enable_external_access: "false",
    threads: "1",
  });
  const conn = await db.connect();
  try {
    const result = await conn.runAndReadAll(
      `WITH matches AS (
    SELECT unnest($1::JSON::VARCHAR[]) AS winner
 ), outcomes AS (SELECT unnest(['Prime Dariya','Prime Mishra','Tie']) AS outcome)
 SELECT outcome, count(winner)::INTEGER AS matches,
 coalesce(round(100.0*count(winner)/NULLIF(sum(count(winner)) OVER(),0),1),0)::DOUBLE AS percentage
 FROM outcomes LEFT JOIN matches ON outcome=winner GROUP BY outcome ORDER BY outcome`,
      [JSON.stringify(history.map((h) => h.winner))],
    );
    return result.getRowObjects();
  } finally {
    conn.closeSync();
    db.closeSync();
  }
}
if (import.meta.main) {
  try {
    const file = process.argv[2];
    if (!file || (await stat(file)).size > 5000000) throw Error();
    const data = JSON.parse(await readFile(file, "utf8"));
    console.table(await report(data.history));
  } catch {
    console.error(
      "Use npm run report -- path/to/Prime-backup.json with a valid backup up to 5 MB.",
    );
    process.exitCode = 1;
  }
}
