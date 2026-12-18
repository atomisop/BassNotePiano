import type { Metadata } from "next";
import { ArrowLeft } from "@/components/ui/appIcons";
import { pageMetadata } from "@/lib/site";
import { MarketingNav } from "@/components/marketing/MarketingNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { ShopBrowser } from "@/components/marketing/ShopBrowser";
import { SHOP_PRODUCTS } from "@/lib/shopProducts";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = pageMetadata({
  title: "Shop",
  description: "Compare starter keyboards and guitars by price. Check current prices and availability on Amazon.",
  path: "/shop",
});

/** Only same-site paths are accepted for the back link, so it can't be pointed at another site. */
function safeBackPath(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}

export default async function ShopPage(props: { searchParams: Promise<{ back?: string | string[] }> }) {
  const searchParams = await props.searchParams;
  const back = safeBackPath(searchParams.back);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <MarketingNav />

      <main id="main-content" tabIndex={-1} className="site-frame site-page gear-page">
        <div>
          {back && (
            <BackLink
              href={back}
              className="site-link mb-5"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </BackLink>
          )}
          {/* One page title; the price caveat is a quiet line under it rather than a boxed notice competing with it. */}
          <header className="site-intro">
            <h1>Starter instruments</h1>
            <p>Compare keyboards and guitars for your first lessons. Check Amazon for current prices and availability.</p>
          </header>

          <ShopBrowser products={SHOP_PRODUCTS} />

          <p className="mt-12 text-small text-slate-400">We&apos;re not affiliated with Amazon and earn nothing from them.</p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
