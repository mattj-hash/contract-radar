import { createClient } from "@supabase/supabase-js";
import { join } from "node:path";
import type { LocalSnapshot } from "@/lib/data/local-snapshot";
import { readSnapshotArtifact } from "@/lib/data/snapshot-artifacts";

const CHUNK_SIZE = 100;

type SnapshotTable =
  | "import_jobs"
  | "vendors"
  | "contracts"
  | "subcontracts"
  | "opportunities"
  | "manual_contacts"
  | "outreach_packets"
  | "proposal_packets"
  | "agent_runs";

async function main() {
  const url = requireEnvironmentVariable("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = requireEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY");
  const snapshot = (await readSnapshotArtifact(join(process.cwd(), "data"))) as LocalSnapshot;
  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  async function upsertTable(table: SnapshotTable, rows: object[]) {
    if (rows.length === 0) {
      console.log(`${table}: 0 rows`);
      return;
    }

    for (let offset = 0; offset < rows.length; offset += CHUNK_SIZE) {
      const chunk = rows.slice(offset, offset + CHUNK_SIZE);
      const { error } = await supabase.from(table).upsert(chunk, { onConflict: "id" });
      if (error) {
        throw new Error(`${table} rows ${offset + 1}-${offset + chunk.length}: ${error.message}`);
      }
      console.log(`${table}: ${Math.min(offset + chunk.length, rows.length)}/${rows.length}`);
    }
  }

  const tables: Array<{ name: SnapshotTable; rows: object[] }> = [
    { name: "import_jobs", rows: snapshot.import_jobs },
    { name: "vendors", rows: snapshot.vendors },
    { name: "contracts", rows: snapshot.contracts },
    { name: "subcontracts", rows: snapshot.subcontracts },
    { name: "opportunities", rows: snapshot.opportunities },
    { name: "manual_contacts", rows: snapshot.manual_contacts },
    { name: "outreach_packets", rows: snapshot.outreach_packets },
    { name: "proposal_packets", rows: snapshot.proposal_packets },
    { name: "agent_runs", rows: snapshot.agent_runs ?? [] },
  ];

  for (const table of tables) {
    await upsertTable(table.name, table.rows);
  }

  const verification = await Promise.all(
    (["vendors", "contracts", "subcontracts", "opportunities", "outreach_packets", "proposal_packets"] as const).map(
      async (table) => {
        const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true });
        if (error) {
          throw new Error(`Could not verify ${table}: ${error.message}`);
        }
        return [table, count ?? 0] as const;
      },
    ),
  );

  console.log("Supabase snapshot load complete.");
  for (const [table, count] of verification) {
    console.log(`${table}: ${count}`);
  }
}

function requireEnvironmentVariable(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
