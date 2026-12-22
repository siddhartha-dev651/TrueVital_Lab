import { readFileSync, writeFileSync } from "node:fs";
import {
  catalog,
  inventory,
  doctors,
  defaults,
  demos,
} from "../src/lib/model.js";
const file = "supabase_schema.sql";
const prefix = readFileSync(file, "utf8").split("-- Seeds")[0];
const quote = (v) => "'" + v.replaceAll("'", "''") + "'";
function insert(name, rows) {
  const columns = Object.keys(rows[0]);
  const values = rows.map(
    (row) =>
      "(" +
      columns
        .map((c) => {
          const v = row[c];
          if (c === "date") return "(now() at time zone 'Asia/Kolkata')::date";
          if (["created_at", "paid_at"].includes(c)) return "now()";
          if (c === "items") return quote(JSON.stringify(v)) + "::jsonb";
          if (Array.isArray(v))
            return "array[" + v.map(quote).join(",") + "]::text[]";
          return typeof v === "string" ? quote(v) : String(v);
        })
        .join(", ") +
      ")",
  );
  return (
    "insert into public." +
    name +
    " (" +
    columns.join(", ") +
    ") values\n" +
    values.join(",\n") +
    "\non conflict(id) do nothing;\n"
  );
}
writeFileSync(
  file,
  prefix +
    "-- Seeds\n" +
    insert("tests_catalog", catalog) +
    insert("inventory_kits", inventory) +
    insert("doctors_ledger", doctors) +
    insert("lab_settings", [defaults]) +
    "-- Optional demo rows. Omit for a live lab.\n" +
    insert("bookings", demos) +
    "commit;\n",
);
