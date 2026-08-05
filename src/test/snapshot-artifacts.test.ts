import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSnapshotArtifacts,
  parseSnapshotArtifact,
  readSnapshotArtifact,
  tryParseSnapshotArtifact,
} from "@/lib/data/snapshot-artifacts";

describe("snapshot artifacts", () => {
  it("round-trips a deterministic gzip artifact", () => {
    const snapshot = {
      generated_at: "2026-08-04T12:00:00.000Z",
      source: "checkbook_nyc_api",
      contracts: [{ id: "contract-1" }],
    };
    const first = buildSnapshotArtifacts(snapshot);
    const second = buildSnapshotArtifacts(snapshot);

    expect(first.json.endsWith("\n")).toBe(true);
    expect(first.gzip.equals(second.gzip)).toBe(true);
    expect(parseSnapshotArtifact(first.gzip, "gzip")).toEqual(snapshot);
    expect(parseSnapshotArtifact(Buffer.from(first.json), "json")).toEqual(snapshot);
  });

  it("returns null for a corrupt gzip artifact so callers can try JSON", () => {
    expect(tryParseSnapshotArtifact(Buffer.from("not-gzip"), "gzip")).toBeNull();
  });

  it("loads the committed gzip artifact when readable JSON is absent", async () => {
    const directory = await mkdtemp(join(tmpdir(), "contract-radar-snapshot-"));
    const snapshot = { source: "checkbook_nyc_api", contracts: [{ id: "contract-1" }] };

    try {
      await writeFile(join(directory, "checkbook-snapshot.json.gz"), buildSnapshotArtifacts(snapshot).gzip);
      await expect(readSnapshotArtifact(directory)).resolves.toEqual(snapshot);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
