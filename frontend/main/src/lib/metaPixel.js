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
