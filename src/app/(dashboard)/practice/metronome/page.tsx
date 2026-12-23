import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { WideLayout } from "@/components/layout/PageLayouts";
import { BackLink } from "@/components/ui/BackLink";
import { MetronomeOnly } from "./MetronomeOnly";

export const metadata = { title: "Metronome" };

export default async function MetronomePage() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/practice/metronome");
  return (
    <WideLayout className="space-y-4">
      <BackLink href="/practice">Back</BackLink>
      <h1 className="text-headline font-semibold text-slate-50">Metronome</h1>
      <section aria-label="Metronome" className="rounded-card bg-neu-base p-5 shadow-raised-low">
        <MetronomeOnly />
      </section>
    </WideLayout>
  );
}
