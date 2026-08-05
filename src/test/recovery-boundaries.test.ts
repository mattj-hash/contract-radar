import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { normalizeOpportunityTiming } from "@/lib/data/dashboard-intelligence";
import { outreachPacketStatusSchema, proposalPacketStatusSchema } from "@/lib/packets/status";

describe("recovery boundaries", () => {
  it("recomputes expiration timing from the contract end date instead of stored countdowns", () => {
    const refreshed = normalizeOpportunityTiming(
      {
        days_until_end: 999,
        fit_score: 65,
        expiration_stage: "watch",
        priority: "low",
      },
      "2026-08-20",
      new Date("2026-08-04T12:00:00Z"),
    );

    expect(refreshed.days_until_end).toBe(16);
    expect(refreshed.expiration_stage).toBe("urgent");
    expect(refreshed.priority).toBe("high");
  });

  it("disables every mutation capability in snapshot mode while leaving the data readable", () => {
    expect(getDataCapabilities(false)).toEqual({
      writable: false,
      canImport: false,
      canGeneratePackets: false,
      canUpdatePipeline: false,
      canManageContacts: false,
      canEditPackets: false,
    });
  });

  it("rejects packet statuses outside the manual review lifecycle", () => {
    expect(outreachPacketStatusSchema.safeParse("sent_to_inbox").success).toBe(false);
    expect(outreachPacketStatusSchema.safeParse("approved").success).toBe(true);
    expect(proposalPacketStatusSchema.safeParse("submitted").success).toBe(true);
    expect(proposalPacketStatusSchema.safeParse("emailed").success).toBe(false);
  });

  it("keeps executable network access confined to official NYC procurement clients", async () => {
    const root = process.cwd();
    const files = await executableFiles([
      join(root, "src", "app"),
      join(root, "src", "components"),
      join(root, "src", "lib"),
      join(root, "scripts"),
    ]);
    const networkFiles: string[] = [];
    const prohibitedRuntimeTokens = [
      "api.resend.com",
      "sam.gov",
      "grants.gov",
      "njstart.gov",
      "linkedin.com",
      "googleapis.com",
      "api.apollo.io",
      "api.hubapi.com",
      "RESEND_API_KEY",
      "CONTRACT_RADAR_INBOX_TO",
    ];

    for (const file of files) {
      const source = await readFile(file, "utf8");
      if (/\bfetch\s*\(/.test(source)) {
        networkFiles.push(relative(root, file));
      }
      for (const token of prohibitedRuntimeTokens) {
        expect(source).not.toContain(token);
      }
    }

    expect(networkFiles).toEqual(["src/lib/checkbook/client.ts", "src/lib/radar/city-record.ts"]);
  });
});

async function executableFiles(roots: string[]) {
  const files: string[] = [];
  for (const root of roots) {
    await collect(root, files);
  }
  return files.toSorted();
}

async function collect(directory: string, files: string[]) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collect(path, files);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") || entry.name.endsWith(".mjs")) {
      files.push(path);
    }
  }
}
