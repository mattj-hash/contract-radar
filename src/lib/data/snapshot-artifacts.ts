import { constants, gzipSync, gunzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type SnapshotArtifactEncoding = "json" | "gzip";

export type SnapshotArtifacts = {
  json: string;
  gzip: Buffer;
};

export function buildSnapshotArtifacts(snapshot: unknown): SnapshotArtifacts {
  const serialized = JSON.stringify(snapshot, null, 2);
  if (serialized === undefined) {
    throw new Error("Cannot serialize an undefined Checkbook snapshot.");
  }

  const json = `${serialized}\n`;
  return {
    json,
    gzip: gzipSync(Buffer.from(json, "utf8"), { level: constants.Z_BEST_COMPRESSION }),
  };
}

export function parseSnapshotArtifact(contents: Uint8Array, encoding: SnapshotArtifactEncoding): unknown {
  const bytes = Buffer.from(contents);
  const json = encoding === "gzip" ? gunzipSync(bytes).toString("utf8") : bytes.toString("utf8");
  const parsed: unknown = JSON.parse(json);
  return parsed;
}

export function tryParseSnapshotArtifact(contents: Uint8Array, encoding: SnapshotArtifactEncoding): unknown | null {
  try {
    return parseSnapshotArtifact(contents, encoding);
  } catch {
    return null;
  }
}

export async function readSnapshotArtifact(directory: string): Promise<unknown> {
  const candidates: Array<{ path: string; encoding: SnapshotArtifactEncoding }> = [
    { path: join(directory, "checkbook-snapshot.json"), encoding: "json" },
    { path: join(directory, "checkbook-snapshot.json.gz"), encoding: "gzip" },
  ];

  for (const candidate of candidates) {
    try {
      return parseSnapshotArtifact(await readFile(candidate.path), candidate.encoding);
    } catch {
      // Try the next local artifact.
    }
  }

  throw new Error(`No valid Checkbook snapshot artifact found in ${directory}.`);
}

export async function writeSnapshotArtifacts(snapshot: unknown, directory: string) {
  const artifacts = buildSnapshotArtifacts(snapshot);
  const jsonPath = join(directory, "checkbook-snapshot.json");
  const gzipPath = join(directory, "checkbook-snapshot.json.gz");

  await mkdir(directory, { recursive: true });
  await Promise.all([writeFile(jsonPath, artifacts.json), writeFile(gzipPath, artifacts.gzip)]);

  return {
    jsonPath,
    gzipPath,
    jsonBytes: Buffer.byteLength(artifacts.json),
    gzipBytes: artifacts.gzip.byteLength,
  };
}
