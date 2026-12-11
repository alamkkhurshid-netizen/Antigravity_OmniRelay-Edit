import React from "react";

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
export const ORG_ID = `${SITE}/#organization`;
export const SITE_ID = `${SITE}/#website`;
export const SOFTWARE_ID = `${SITE}/#software`;
export const FOUNDER_ID = `${SITE}/#founder`;

type Node = Record<string, unknown>;

export const ref = (id: string) => ({ "@id": id });

export const orgRef = () => ref(ORG_ID);

export const orgStub = (): Node => ({
  "@type": "Organization",
  "@id": ORG_ID,
  name: "Synthycon",
  url: SITE,
});

export const webPage = (opts: {
  path: string;
  name: string;
  description: string;
  dateModified?: string;
}): Node => ({
  "@type": "WebPage",
  "@id": `${SITE}${opts.path}#webpage`,
  url: `${SITE}${opts.path}`,
  name: opts.name,
  description: opts.description,
  isPartOf: ref(SITE_ID),
  inLanguage: "en-IN",
  dateModified: opts.dateModified ?? new Date().toISOString().slice(0, 10),
  breadcrumb: ref(`${SITE}${opts.path}#breadcrumb`),
});

export const breadcrumb = (
  path: string,
  trail: { name: string; path?: string }[]
): Node => ({
  "@type": "BreadcrumbList",
  "@id": `${SITE}${path}#breadcrumb`,
  itemListElement: trail.map((t, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: t.name,
    ...(t.path !== undefined ? { item: `${SITE}${t.path || "/"}` } : {}),
  })),
});

export const inrOffer = (price: string, name?: string): Node => ({
  "@type": "Offer",
  ...(name ? { name } : {}),
  price,
  priceCurrency: "INR",
  availability: "https://schema.org/InStock",
  url: `${SITE}/pricing`,
  eligibleRegion: { "@type": "Country", name: "India" },
  seller: orgRef(),
  priceSpecification: {
    "@type": "UnitPriceSpecification",
    price,
    priceCurrency: "INR",
    unitText: "MONTH",
    billingDuration: 1,
    valueAddedTaxIncluded: false,
  },
});

export const clinicService = (opts: {
  path: string;
  name: string;
  description: string;
  serviceType: string;
  price: string;
  audience: string[];
}): Node => ({
  "@type": "Service",
  "@id": `${SITE}${opts.path}#service`,
  name: opts.name,
  description: opts.description,
  serviceType: opts.serviceType,
  url: `${SITE}${opts.path}`,
  provider: orgRef(),
  areaServed: [{ "@type": "Country", name: "India" }],
  availableLanguage: [
    { "@type": "Language", name: "English", alternateName: "en-IN" },
    { "@type": "Language", name: "Hindi", alternateName: "hi-IN" },
    { "@type": "Language", name: "Bengali", alternateName: "bn-IN" },
  ],
  audience: opts.audience.map((a) => ({ "@type": "BusinessAudience", name: a })),
  offers: inrOffer(opts.price),
  isRelatedTo: ref(SOFTWARE_ID),
});

export const graph = (nodes: Node[]) => ({
  "@context": "https://schema.org",
  "@graph": nodes,
});

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
