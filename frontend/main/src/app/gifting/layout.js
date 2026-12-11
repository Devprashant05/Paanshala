const SITE = "https://paanshala.com";
const URL = `${SITE}/gifting`;
const TITLE = "buy paan gifting products | Paanshala";
const DESCRIPTION =
  "Shop paan and mukhwas gifts from Paanshala. Beautifully packed gift boxes for weddings, festivals, family and corporate gifting. Order online.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    type: "website",
    url: URL,
    siteName: "Paanshala",
    title: TITLE,
    description: DESCRIPTION,
    images: [
      { url: `${SITE}/gifting.png`, alt: "Paanshala gifting collection" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [`${SITE}/gifting.png`],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": `${URL}#page`,
      url: URL,
      name: "Paanshala Gifting",
      description: DESCRIPTION,
      isPartOf: { "@type": "WebSite", name: "Paanshala", url: SITE },
      primaryImageOfPage: `${SITE}/gifting.png`,
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE },
        { "@type": "ListItem", position: 2, name: "Gifting", item: URL },
      ],
    },
  ],
};

export default function GiftingLayout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {children}
    </>
  );
}
