import { join } from "node:path";
import { readSnapshotArtifact, writeSnapshotArtifacts } from "@/lib/data/snapshot-artifacts";

async function main() {
  const directory = join(process.cwd(), "data");
  const snapshot = await readSnapshotArtifact(directory);
  const artifacts = await writeSnapshotArtifacts(snapshot, directory);
  console.log(`Packaged Checkbook snapshot: ${artifacts.jsonBytes} JSON bytes, ${artifacts.gzipBytes} gzip bytes.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
