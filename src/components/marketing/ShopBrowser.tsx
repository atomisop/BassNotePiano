"use client";

import { BlurhashImage } from "@/components/ui/BlurhashImage";
import { useState } from "react";
import { ArrowUpRight } from "@/components/ui/appIcons";
import type { ShopProduct } from "@/lib/shopProducts";

type Category = "all" | "keyboard" | "guitar";
type PriceBand = "any" | "under120" | "120to150" | "over150";

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "all", label: "All" },
  { id: "keyboard", label: "Keyboards" },
  { id: "guitar", label: "Guitars" },
];

const PRICE_BANDS: { id: PriceBand; label: string; test: (cents: number) => boolean }[] = [
  { id: "any", label: "Any price", test: () => true },
  { id: "under120", label: "Under $120", test: (c) => c < 12000 },
  { id: "120to150", label: "$120 to $150", test: (c) => c >= 12000 && c <= 15000 },
  { id: "over150", label: "Over $150", test: (c) => c > 15000 },
];

function formatUsd(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function ProductCard({ product }: { product: ShopProduct }) {
  return (
    <article className="gear-pick">
      <div className="relative aspect-[7/5] overflow-hidden rounded-xl bg-white">
        <BlurhashImage
          src={product.image}
          alt=""
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
          className="object-contain p-6 mix-blend-multiply"
        />
      </div>
      <h2>{product.brand} {product.name}</h2>
      <p>{product.blurb}</p>
      <div className="gear-store">
        <span>{formatUsd(product.priceCents)}</span>
        <a href={product.amazonUrl} target="_blank" rel="noopener noreferrer" className="site-link">
          View on Amazon
          <span className="sr-only"> for {product.brand} {product.name} (opens in a new tab)</span>
          <ArrowUpRight aria-hidden size={17} />
        </a>
      </div>
    </article>
  );
}

export function ShopBrowser({ products }: { products: ShopProduct[] }) {
  const [category, setCategory] = useState<Category>("all");
  const [band, setBand] = useState<PriceBand>("any");

  const test = PRICE_BANDS.find((b) => b.id === band)!.test;
  const shown = products.filter((p) => (category === "all" || p.category === category) && test(p.priceCents));

  return (
    <div>
      <div className="gear-tools">
        <label>Instrument
          <select data-bare value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label>Price
          <select data-bare value={band} onChange={(e) => setBand(e.target.value as PriceBand)}>
            {PRICE_BANDS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </label>
        <div>
          <span role="status">{shown.length} {shown.length === 1 ? "instrument" : "instruments"}</span>
          {(category !== "all" || band !== "any") && (
            <button type="button" className="site-link" onClick={() => { setCategory("all"); setBand("any"); }}>
              Clear filters
            </button>
          )}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="my-10 text-body text-slate-300">Try a different price range to see more options.</p>
      ) : (
        <div className="gear-list">
          {shown.map((product) => <ProductCard key={product.slug} product={product} />)}
        </div>
      )}
    </div>
  );
}
