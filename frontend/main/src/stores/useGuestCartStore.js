import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getLineTotal } from "@/lib/pricing";

// basePrice = single pack/set price; price = average unit price after discount
const priceLine = (item, quantity) => {
  const totalPrice = getLineTotal(
    item.basePrice,
    quantity,
    item.isWeightProduct,
  );
  return {
    ...item,
    quantity,
    totalPrice,
    price: Math.round(totalPrice / quantity),
  };
};

export const useGuestCartStore = create(
  persist(
    (set, get) => ({
      items: [],

      /* ── add ── */
      addItem: (item) => {
        const { items } = get();
        const key = `${item.productId}-${item.variantSetSize ?? "default"}`;

        const existing = items.find(
          (i) =>
            i.productId === item.productId &&
            (i.variantSetSize ?? "default") ===
              (item.variantSetSize ?? "default"),
        );

        if (existing) {
          set({
            items: items.map((i) =>
              i._key === existing._key
                ? priceLine(
                    {
                      ...i,
                      basePrice: item.price,
                      isWeightProduct: Boolean(
                        item.isWeightProduct || i.isWeightProduct,
                      ),
                    },
                    i.quantity + (item.quantity || 1),
                  )
                : i,
            ),
          });
        } else {
          set({
            items: [
              ...items,
              priceLine(
                { ...item, basePrice: item.price, _key: key },
                item.quantity || 1,
              ),
            ],
          });
        }
      },

      /* ── update quantity ── */
      updateItem: ({ productId, quantity, variantSetSize }) => {
        if (quantity < 1)
          return get().removeItem({ productId, variantSetSize });

        set({
          items: get().items.map((i) =>
            i.productId === productId &&
            (i.variantSetSize ?? "default") === (variantSetSize ?? "default")
              ? priceLine(i, quantity)
              : i,
          ),
        });
      },

      /* ── remove ── */
      removeItem: ({ productId, variantSetSize }) => {
        set({
          items: get().items.filter(
            (i) =>
              !(
                i.productId === productId &&
                (i.variantSetSize ?? "default") ===
                  (variantSetSize ?? "default")
              ),
          ),
        });
      },

      /* ── clear ── */
      clearCart: () => set({ items: [] }),
    }),
    {
      name: "paanshala-guest-cart",
      version: 1,
      // Older carts: keep paan sets; remove other items, whose saved price may be wrong
      migrate: (saved) => ({
        ...saved,
        items: (saved?.items || [])
          .filter((i) => i.variantSetSize)
          .map((i) => ({ ...i, basePrice: i.price })),
      }),
      // Only persist items — never persist derived values
      partialize: (state) => ({ items: state.items }),
    },
  ),
);
