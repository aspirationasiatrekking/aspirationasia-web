import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../src/app/admin/(protected)/packages/[packageId]/preview/PackagePreviewClient.tsx", import.meta.url));
const original = readFileSync(path, "utf8");
if (original.includes("<PackageBookingLayout")) {
  console.log("Preview booking layout is already installed.");
  process.exit(0);
}
let source = original.replace(/import PackageCommercialDetails from ["']@\/components\/packages\/PackageCommercialDetails["'];/, 'import PackageBookingLayout from "@/components/packages/PackageBookingLayout";');
const oldLayout = /<div className="max-w-4xl">([\s\S]*?<PackageCommercialDetails\s+details=\{data\.details\}\s*\/>[\s\S]*?)<\/div>(\s*<\/article>)/;
if (source === original || !oldLayout.test(source)) {
  console.error("Preview uses a different layout. No changes made. Share PackagePreviewClient.tsx before continuing.");
  process.exit(1);
}
source = source.replace(oldLayout, (_match, content, end) =>
  '<PackageBookingLayout details={data.details} title={data.package.title} durationDays={data.package.duration_value} preview>' +
  content.replace(/^[ \t]*<PackageCommercialDetails\s+details=\{data\.details\}\s*\/>\r?\n/m, "") +
  "</PackageBookingLayout>" + end,
);
if (source.includes("<PackageCommercialDetails") || !source.includes("</PackageBookingLayout>")) {
  console.error("Preview migration did not match safely. No changes made.");
  process.exit(1);
}
writeFileSync(path, source);
console.log("Updated preview with the shared pricing and departure layout.");
