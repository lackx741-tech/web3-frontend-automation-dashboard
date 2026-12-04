import { ReviewDesk } from "@/components/review-desk";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureSeed();
  return <ReviewDesk />;
}
