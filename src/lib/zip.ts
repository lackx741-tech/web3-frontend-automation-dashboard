import JSZip from "jszip";
import { summarizePatch } from "@/lib/clone";

export async function buildReviewZip(input: {
  title: string;
  summary: string;
  sourceHtml: string;
  patchedHtml: string;
  scriptJs?: string | null;
  wagmiModule?: string | null;
  addressMap: Record<string, string>;
  configJson?: Record<string, unknown> | null;
  reviewNotes?: string | null;
}) {
  const zip = new JSZip();
  const folder = zip.folder("nexus-review") ?? zip;
  const summary = summarizePatch(input.sourceHtml, input.patchedHtml, input.addressMap);

  folder.file(
    "REVIEW.md",
    `# ${input.title}

${input.summary}

## Gate
This packet is for operator review only. It does not deploy. After you read the diff and the compiled script, queue a redeploy packet from the desk.

## Capture
- title: ${summary.title}
- bytes in / out: ${summary.bytesIn} / ${summary.bytesOut}
- unique addresses in: ${summary.uniqueAddressesIn}

## Address map
${
  summary.replacements.length
    ? summary.replacements.map((item) => `- ${item.from} → ${item.to} (${item.hits} hits)`).join("\n")
    : "- none"
}

## Operator notes
${input.reviewNotes || "None yet."}
`,
  );

  folder.file("original/index.html", input.sourceHtml);
  folder.file("patched/index.html", input.patchedHtml);
  folder.file(
    "patched/script.js",
    input.scriptJs ?? "// No compiled build was attached to this packet.",
  );
  folder.file("address-map.json", JSON.stringify(input.addressMap, null, 2));
  folder.file("diff-summary.json", JSON.stringify(summary, null, 2));

  const bytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  return Buffer.from(bytes);
}

export function zipFilename(title: string, id: number) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
  return `${slug || "nexus-review"}-${id}.zip`;
}
