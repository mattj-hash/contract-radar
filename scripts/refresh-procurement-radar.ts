import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { compileRadarDataset } from "../src/lib/radar/compile";
import { fetchCityRecordRadarInputs } from "../src/lib/radar/city-record";
import { buildSnapshotArtifacts } from "../src/lib/data/snapshot-artifacts";

async function main() {
  const asOf = parseAsOf(process.env["RADAR_AS_OF"]);
  const live = await fetchCityRecordRadarInputs(asOf);
  const dataset = compileRadarDataset({
    solicitations: live.solicitations,
    awards: live.awards,
    asOf,
    generatedAt: live.fetchedAt,
    mode: "snapshot",
  });
  const artifacts = buildSnapshotArtifacts(dataset);
  const directory = join(process.cwd(), "data");
  const jsonPath = join(directory, "procurement-radar.json");
  const gzipPath = join(directory, "procurement-radar.json.gz");

  await mkdir(directory, { recursive: true });
  await Promise.all([writeFile(jsonPath, artifacts.json), writeFile(gzipPath, artifacts.gzip)]);

  const lanes = Object.fromEntries(
    ["bid_now", "partner_path", "capture_ahead", "market_watch", "adjacent"].map((lane) => [
      lane,
      dataset.opportunities.filter((opportunity) => opportunity.lane === lane).length,
    ]),
  );
  console.log(
    JSON.stringify(
      {
        generatedAt: dataset.generatedAt,
        asOf: dataset.asOf,
        total: dataset.opportunities.length,
        lanes,
        jsonBytes: Buffer.byteLength(artifacts.json),
        gzipBytes: artifacts.gzip.byteLength,
      },
      null,
      2,
    ),
  );
}

function parseAsOf(value: string | undefined) {
  if (!value) return new Date();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("RADAR_AS_OF must use YYYY-MM-DD.");
  const parsed = new Date(`${value}T12:00:00-04:00`);
  if (Number.isNaN(parsed.getTime())) throw new Error("RADAR_AS_OF is invalid.");
  return parsed;
}

void main();
