"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift,
  Sparkles,
  ShoppingCart,
  ShoppingBag,
  Eye,
  Loader2,
  Star,
  ArrowRight,
  Heart,
  PackageCheck,
  MessageCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { useProductStore } from "@/stores/useProductStore";
import { useCategoryStore } from "@/stores/useCategoryStore";
import { useCartStore } from "@/stores/useCartStore";
import { useUserStore } from "@/stores/useUserStore";
import { useGuestCartStore } from "@/stores/useGuestCartStore";
import { useCheckoutUIStore } from "@/stores/useCheckoutUIStore";
import { useGuestCheckoutUIStore } from "@/stores/useGuestCheckoutUIStore";

/* The category slug this page is built on */
const GIFT_SLUG = "gifting";

/* true  = /public/gifting.png already has the title written on it
   false = the page writes "Gifting" over the image */
const HERO_HAS_TEXT = false;

const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "price-low", label: "Price: Low to High" },
  { value: "price-high", label: "Price: High to Low" },
  { value: "newest", label: "Newest First" },
];

const resolveId = (f) => (f && typeof f === "object" ? f._id : f) || null;

const priceOf = (p) =>
  p.isPaan && p.variants?.length
    ? p.variants[0].discountedPrice
    : p.discountedPrice;

export default function GiftingPage() {
  const { categories, fetchActiveCategories } = useCategoryStore();
  const { filteredProducts, loading, filterProducts } = useProductStore();
  const { isAuthenticated } = useUserStore();

  const [activeChildId, setActiveChildId] = useState(null);
  const [sortBy, setSortBy] = useState("featured");

  useEffect(() => {
    if (!categories.length) fetchActiveCategories();
  }, []);

  // The gifting category (root, or a child if it was set up that way)
  const giftCategory = useMemo(() => {
    for (const root of categories) {
      if (root.slug?.toLowerCase() === GIFT_SLUG)
        return { ...root, isRoot: true };
      const child = root.children?.find(
        (c) => c.slug?.toLowerCase() === GIFT_SLUG,
      );
      if (child) return { ...child, isRoot: false };
    }
    return null;
  }, [categories]);

  const occasions = giftCategory?.isRoot ? giftCategory.children || [] : [];

  useEffect(() => {
    if (!giftCategory) return;
    if (activeChildId) filterProducts({ category: activeChildId });
    else if (giftCategory.isRoot)
      filterProducts({ parentCategory: giftCategory._id });
    else filterProducts({ category: giftCategory._id });
  }, [giftCategory, activeChildId]);

  // Safety net: only ever show products that belong to gifting
  const products = useMemo(() => {
    if (!giftCategory) return [];
    let list = filteredProducts.filter((p) => {
      const catId = resolveId(p.category);
      const parentId = resolveId(p.parentCategory);
      if (activeChildId) return catId === activeChildId;
      return giftCategory.isRoot
        ? parentId === giftCategory._id
        : catId === giftCategory._id;
    });

    list = [...list];
    switch (sortBy) {
      case "price-low":
        list.sort((a, b) => priceOf(a) - priceOf(b));
        break;
      case "price-high":
        list.sort((a, b) => priceOf(b) - priceOf(a));
        break;
      case "newest":
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      default:
        list.sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0));
    }
    return list;
  }, [filteredProducts, giftCategory, activeChildId, sortBy]);

  const waiting = loading || (!categories.length && !giftCategory);

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      {/* ── Hero ── */}
      <section className="relative w-full overflow-hidden bg-[#f6f0e0]">
        {/* Banner image: taller crop on phones, wide on desktop */}
        <div className="relative w-full aspect-4/3 sm:aspect-video md:aspect-16/7 lg:aspect-16/6">
          <Image
            src="/gifting.png"
            alt="Paan and mukhwas gift boxes with rose petals, brass bowls and betel leaves"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />

          {/* Title sits in the empty centre, between the two gold ornaments */}
          {!HERO_HAS_TEXT && (
            <div className="absolute inset-0 flex items-center justify-center px-4">
              <div className="text-center w-[58%] sm:w-[48%] max-w-2xl">
                <p className="text-[9px] sm:text-xs md:text-sm font-semibold uppercase tracking-[0.3em] text-[#b8941f]">
                  Paanshala
                </p>
                <h1 className="mt-1 sm:mt-2 text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-bold leading-none tracking-tight text-[#2d5016]">
                  Gifting
                </h1>
                <div className="mx-auto mt-2 sm:mt-4 h-0.5 w-12 sm:w-20 bg-[#d4af37]" />
                <p className="mt-2 sm:mt-4 text-[11px] leading-snug sm:text-base md:text-lg lg:text-xl text-[#5a4a1f] font-medium">
                  Gifts that say it with a little tradition
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Keep a real heading for screen readers and SEO */}
        {HERO_HAS_TEXT && <h1 className="sr-only">Paanshala Gifting</h1>}

        {/* Intro + buttons */}
        <div className="relative max-w-3xl mx-auto px-4 md:px-8 py-8 md:py-10 text-center">
          <span className="inline-flex items-center gap-2 text-[#2d5016] text-xs font-semibold uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
            The Paanshala Gift Collection
          </span>
          <p className="mt-3 text-base md:text-lg text-gray-700 leading-relaxed">
            Thoughtfully curated paan gifts for weddings, festivals, family and
            friends. Beautifully packed, made to be remembered.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <a
              href="#gifts"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#2d5016] text-white font-bold text-sm hover:bg-[#3d6820] transition-colors"
            >
              Explore Gifts <ArrowRight className="w-4 h-4" />
            </a>
            <Link
              href="/bulk-order"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl border-2 border-[#d4af37] text-[#2d5016] font-semibold text-sm hover:bg-[#d4af37] hover:text-black transition-colors"
            >
              Corporate &amp; Bulk Gifting
            </Link>
          </div>
        </div>
        <div className="h-0.75 bg-linear-to-r from-transparent via-[#d4af37] to-transparent opacity-60" />
      </section>

      {/* ── Highlights ── */}
      {/* <section className="max-w-7xl mx-auto px-4 md:px-8 mt-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              icon: Gift,
              title: "Beautifully Packed",
              text: "Gift-ready presentation in every box.",
            },
            {
              icon: Heart,
              title: "Made with Care",
              text: "Crafted for celebrations big and small.",
            },
            {
              icon: PackageCheck,
              title: "Easy Ordering",
              text: "Order online, or talk to us for bulk gifting.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="flex items-start gap-4 bg-white rounded-2xl border border-gray-100 shadow-md p-5"
            >
              <div className="w-11 h-11 shrink-0 rounded-xl bg-[#2d5016]/10 flex items-center justify-center">
                <Icon className="w-5 h-5 text-[#2d5016]" />
              </div>
              <div>
                <p className="font-bold text-gray-900 text-sm">{title}</p>
                <p className="text-sm text-gray-500 mt-0.5">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section> */}

      {/* ── Products ── */}
      <section
        id="gifts"
        className="max-w-7xl mx-auto px-4 md:px-8 pt-16 pb-20 scroll-mt-28"
      >
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
            Find the perfect gift
          </h2>
          <div className="mx-auto mt-4 h-0.5 w-16 bg-[#d4af37]" />
        </div>

        {/* Occasion pills */}
        {occasions.length > 0 && (
          <div className="flex items-center justify-center gap-2 flex-wrap mb-8">
            <Pill
              active={!activeChildId}
              onClick={() => setActiveChildId(null)}
            >
              All Gifts
            </Pill>
            {occasions.map((c) => (
              <Pill
                key={c._id}
                active={activeChildId === c._id}
                onClick={() =>
                  setActiveChildId((p) => (p === c._id ? null : c._id))
                }
              >
                {c.name}
              </Pill>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mb-6 gap-3">
          <p className="text-sm text-gray-500">
            <span className="font-bold text-gray-800">{products.length}</span>{" "}
            gift{products.length !== 1 ? "s" : ""}
          </p>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#2d5016]/20"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {waiting ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 md:gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} />
            ))}
          </div>
        ) : !giftCategory || products.length === 0 ? (
          <Empty />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 md:gap-6">
            <AnimatePresence>
              {products.map((product, i) => (
                <motion.div
                  key={product._id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: Math.min(i, 8) * 0.05, duration: 0.35 }}
                  className="h-full"
                >
                  <GiftCard
                    product={product}
                    isAuthenticated={isAuthenticated}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* ── SEO content ── */}
      <SeoContent />

      {/* ── Bulk gifting CTA ── */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#1e3a0f] to-[#3d6820] px-6 md:px-14 py-12 md:py-14 text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#d4af37]/10 blur-2xl" />
          <div className="relative">
            <h3 className="text-2xl md:text-3xl font-bold text-white">
              Gifting for a wedding, event or your team?
            </h3>
            <p className="mt-2 text-white/70 max-w-xl">
              Tell us what you have in mind and we will help you plan it.
            </p>
          </div>
          <div className="relative flex flex-wrap justify-center gap-3 shrink-0">
            <Link
              href="/bulk-order"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#d4af37] text-black font-bold text-sm hover:bg-[#f4d03f] transition-colors"
            >
              Bulk Orders <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/get-in-touch"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-white/25 text-white font-semibold text-sm hover:bg-white/10 transition-colors"
            >
              <MessageCircle className="w-4 h-4" /> Talk to Us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ═══════════ SEO CONTENT ═══════════
   Plain text in the page so search engines can read it.
   Check every statement is true for your business before publishing. */
const FAQS = [
  {
    q: "What kind of gifts does Paanshala offer?",
    a: "Our gifting collection brings together paan and mukhwas gifts, packed to give. Browse the collection above to see what is available right now, and choose by occasion where categories are shown.",
  },
  {
    q: "Can I order gifts in bulk for a wedding or corporate event?",
    a: "Yes. For weddings, festivals, events and corporate gifting, visit our Bulk Order page or contact us and tell us what you have in mind.",
  },
  {
    q: "Can I choose a delivery date for fresh paan gifts?",
    a: "Fresh and pre-order items are made for a date and time you choose at checkout. Please allow at least 12 hours of advance notice.",
  },
  {
    q: "Is there free delivery on gifts?",
    a: "Shipping charges and any free-delivery offer are shown at checkout, before you pay.",
  },
  {
    q: "Can I build my own paan gift box?",
    a: "Yes. Use our Make Your Own Combo page to choose your own paan and put together a box.",
  },
];

function SeoContent() {
  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 pb-16">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 md:p-10">
        <h2 className="text-2xl md:text-3xl font-bold text-gray-900">
          Paan gifts for every celebration
        </h2>
        <div className="mt-4 space-y-4 text-gray-600 leading-relaxed">
          <p>
            Paan has always been part of how India celebrates: at weddings,
            festivals, family gatherings and moments of welcome. Paanshala
            brings that tradition to you as thoughtfully packed gifts, ready to
            give to someone you care about.
          </p>
          <p>
            Whether you are looking for a gift for Diwali, a wedding, a
            housewarming or a thank-you, our gifting collection has something to
            suit. Planning something bigger? Our{" "}
            <Link
              href="/bulk-order"
              className="text-[#2d5016] font-semibold underline underline-offset-2"
            >
              bulk and corporate orders
            </Link>{" "}
            are made for events and teams, and you can design your own box with{" "}
            <Link
              href="/create-your-paan"
              className="text-[#2d5016] font-semibold underline underline-offset-2"
            >
              Make Your Own Combo
            </Link>
            . You can also explore the full{" "}
            <Link
              href="/shop"
              className="text-[#2d5016] font-semibold underline underline-offset-2"
            >
              Paanshala shop
            </Link>
            .
          </p>
        </div>

        <h2 className="mt-10 text-2xl md:text-3xl font-bold text-gray-900">
          Gifting questions, answered
        </h2>
        <div className="mt-4 divide-y divide-gray-100">
          {FAQS.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-gray-900">
                <h3 className="text-base md:text-lg font-semibold">{f.q}</h3>
                <span className="text-[#d4af37] text-2xl leading-none transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-gray-600 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════ PILL ═══════════ */
function Pill({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-5 py-2 rounded-full text-sm font-semibold border transition-all whitespace-nowrap",
        active
          ? "bg-[#2d5016] text-white border-[#2d5016] shadow-md"
          : "bg-white text-gray-600 border-gray-200 hover:border-[#2d5016]/40 hover:text-[#2d5016]",
      )}
    >
      {children}
    </button>
  );
}

/* ═══════════ PRODUCT CARD ═══════════ */
function GiftCard({ product, isAuthenticated }) {
  const router = useRouter();
  const { addToCart } = useCartStore();
  const { addItem: addGuestItem } = useGuestCartStore();
  const { openCheckout } = useCheckoutUIStore();
  const { openGuestCheckout } = useGuestCheckoutUIStore();
  const [adding, setAdding] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);

  const isPaan = product.isPaan;
  const hasVariants = isPaan && product.variants?.length > 0;
  const images = product.images || [];

  const displayPrice = hasVariants
    ? product.variants[0].discountedPrice
    : product.discountedPrice;
  const originalPrice = hasVariants
    ? product.variants[0].originalPrice
    : product.originalPrice;

  const priceRange =
    hasVariants && product.variants.length > 1
      ? (() => {
          const prices = product.variants.map((v) => v.discountedPrice);
          const min = Math.min(...prices);
          const max = Math.max(...prices);
          return min === max ? `₹${min}` : `₹${min} – ₹${max}`;
        })()
      : null;

  const discount =
    originalPrice && displayPrice && originalPrice > displayPrice
      ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
      : 0;

  const outOfStock = hasVariants
    ? product.variants.every((v) => (v.stock ?? 0) === 0)
    : (product.stock ?? 0) === 0;

  // Paan and pre-order items are configured on the product page
  const needsDetailPage =
    isPaan ||
    /paan thaal/i.test(
      `${product.parentCategory?.name || ""} ${product.category?.name || ""}`,
    );

  const guestLine = () => ({
    productId: product._id,
    name: product.name,
    categoryId: product.category?._id || product.category || null,
    parentCategoryId:
      product.parentCategory?._id || product.parentCategory || null,
    image: images[0] || null,
    price: product.discountedPrice,
    originalPrice: product.originalPrice,
    isWeightProduct: Boolean(product.baseWeight),
    isPaan: false,
    variantSetSize: null,
    quantity: 1,
  });

  const handleAdd = async () => {
    if (outOfStock) return;
    if (needsDetailPage) return router.push(`/shop/${product.slug}`);
    if (isAuthenticated) {
      setAdding(true);
      const ok = await addToCart({ productId: product._id, quantity: 1 });
      if (ok) toast.success("Added to cart!");
      setAdding(false);
    } else {
      addGuestItem(guestLine());
      toast.success(`${product.name} added to cart!`);
    }
  };

  const handleBuy = async () => {
    if (outOfStock) return;
    if (needsDetailPage) return router.push(`/shop/${product.slug}`);
    if (isAuthenticated) {
      await addToCart({ productId: product._id, quantity: 1 });
      openCheckout();
    } else {
      addGuestItem(guestLine());
      openGuestCheckout();
    }
  };

  return (
    <div
      className="group h-full flex flex-col bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
      onMouseEnter={() => images.length > 1 && setImgIndex(1)}
      onMouseLeave={() => setImgIndex(0)}
    >
      <Link
        href={`/shop/${product.slug}`}
        className="block relative overflow-hidden bg-gray-50"
        style={{ paddingBottom: "100%" }}
      >
        <Image
          src={images[imgIndex] || images[0] || "/placeholder-product.png"}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
          {discount > 0 && (
            <span className="bg-[#d4af37] text-black text-[11px] font-bold px-2.5 py-1 rounded-lg shadow">
              {discount}% off
            </span>
          )}
          {product.isFeatured && !discount && (
            <span className="bg-[#2d5016] text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow">
              Popular
            </span>
          )}
        </div>
        {outOfStock && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-10">
            <span className="bg-white text-gray-900 px-5 py-2 rounded-full font-bold text-sm">
              Out of Stock
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-col flex-1 p-4 md:p-5">
        <Link href={`/shop/${product.slug}`}>
          <h3 className="font-bold text-[15px] md:text-base text-gray-900 line-clamp-2 leading-snug group-hover:text-[#2d5016] transition-colors">
            {product.name}
          </h3>
        </Link>

        <div className="mt-2 flex items-center gap-1">
          <Star
            className={cn(
              "w-3.5 h-3.5",
              product.averageRating > 0
                ? "fill-[#d4af37] text-[#d4af37]"
                : "text-gray-300",
            )}
          />
          <span className="text-xs text-gray-500">
            {product.averageRating > 0
              ? `${product.averageRating.toFixed(1)} (${product.totalReviews})`
              : "No reviews yet"}
          </span>
        </div>

        <div className="flex-1" />

        <div className="mt-4 flex items-baseline gap-2 flex-wrap">
          {priceRange ? (
            <span className="text-lg font-extrabold text-gray-900">
              {priceRange}
            </span>
          ) : (
            <>
              <span className="text-xl font-extrabold text-[#2d5016]">
                ₹{displayPrice}
              </span>
              {discount > 0 && (
                <span className="text-sm text-gray-400 line-through">
                  ₹{originalPrice}
                </span>
              )}
            </>
          )}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button
            onClick={handleAdd}
            disabled={outOfStock || adding}
            className={cn(
              "w-full sm:flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all",
              outOfStock
                ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                : "bg-[#2d5016] hover:bg-[#3d6820] text-white",
            )}
          >
            {adding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : needsDetailPage ? (
              <>
                <Eye className="w-4 h-4" /> Options
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4" /> Add
              </>
            )}
          </button>
          {!needsDetailPage && (
            <button
              onClick={handleBuy}
              disabled={outOfStock}
              className={cn(
                "w-full sm:flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border-2 transition-all",
                outOfStock
                  ? "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                  : "border-[#d4af37] text-[#2d5016] bg-[#d4af37]/10 hover:bg-[#d4af37] hover:text-black",
              )}
            >
              <ShoppingBag className="w-4 h-4" /> Buy Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════ SKELETON + EMPTY ═══════════ */
function Skeleton() {
  return (
    <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 animate-pulse">
      <div className="w-full bg-gray-200" style={{ paddingBottom: "100%" }} />
      <div className="p-5 space-y-3">
        <div className="h-4 bg-gray-200 rounded w-3/4" />
        <div className="h-3 bg-gray-200 rounded w-1/3" />
        <div className="h-6 bg-gray-200 rounded w-24" />
        <div className="h-10 bg-gray-200 rounded-xl" />
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="text-center py-20">
      <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-[#2d5016]/10 mb-5">
        <Gift className="w-9 h-9 text-[#2d5016]" />
      </div>
      <h3 className="text-xl font-bold text-gray-900">
        Gifts are on their way
      </h3>
      <p className="mt-2 text-gray-500 max-w-sm mx-auto text-sm">
        We are putting the finishing touches on this collection. Check back
        soon, or tell us what you are looking for.
      </p>
      <Link
        href="/get-in-touch"
        className="inline-flex mt-6 px-6 py-2.5 bg-[#2d5016] text-white rounded-xl font-semibold hover:bg-[#3d6820] transition-colors text-sm"
      >
        Contact Us
      </Link>
    </div>
  );
}
