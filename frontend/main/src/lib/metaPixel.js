export const getContentId = (productId, isPaan, setSize) =>
  isPaan ? `${productId}-${setSize}` : String(productId);

// items: [{ productId, isPaan, setSize, quantity, price }]
// price = price of one unit or set
export function trackProductEvent(event, items, value, eventID, attempt = 0) {
  if (typeof window === "undefined") return;

  if (!window.fbq) {
    // Wait up to about 5 seconds for the Pixel to initialise
    if (attempt < 20) {
      setTimeout(
        () => trackProductEvent(event, items, value, eventID, attempt + 1),
        250,
      );
    }
    return;
  }

  const contents = items.map((i) => ({
    id: getContentId(i.productId, i.isPaan, i.setSize),
    quantity: i.quantity,
    item_price: i.price,
  }));

  window.fbq(
    "track",
    event,
    {
      content_ids: contents.map((c) => c.id),
      contents,
      content_type: "product",
      value,
      currency: "INR",
    },
    eventID ? { eventID } : undefined,
  );
}

// The feed adds a set size only to paan IDs
const toPixelItem = (productId, setSize, quantity, price) => ({
  productId: String(productId),
  isPaan: Boolean(setSize),
  setSize,
  quantity,
  price,
});

export function trackCheckout(lines, value) {
  try {
    trackProductEvent(
      "InitiateCheckout",
      lines.map((l) =>
        toPixelItem(l.productId, l.variantSetSize, l.quantity, l.price),
      ),
      value,
    );
  } catch (e) {
    console.error("Meta InitiateCheckout failed", e);
  }
}

export function trackPurchase(order) {
  // Tracking must never interrupt checkout
  try {
    if (!order?._id) return;

    const key = `meta_purchase_${order._id}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}

    trackProductEvent(
      "Purchase",
      order.items.map((i) =>
        toPixelItem(
          i.product?._id || i.product,
          i.variantSetSize,
          i.quantity,
          i.price,
        ),
      ),
      order.totalAmount,
      String(order._id), // Event ID
    );

    try {
      localStorage.setItem(key, "1");
    } catch {}
  } catch (e) {
    console.error("Meta Purchase failed", e);
  }
}
