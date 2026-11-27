// All cart prices are calculated here, never taken from the browser.

// Bundle discount for non-paan products sold by weight (same rates as the product page)
const getBundleDiscount = (quantity) => {
    if (quantity >= 3) return 0.1;
    if (quantity === 2) return 0.05;
    return 0;
};

export const isValidQuantity = (quantity) =>
    Number.isInteger(quantity) && quantity >= 1;

export const findPaanVariant = (product, setSize) =>
    product.variants.find((v) => Number(v.setSize) === Number(setSize));

// Returns { price, totalPrice }, or null if the paan set doesn't exist
export const getLinePricing = (product, quantity, setSize) => {
    if (product.isPaan) {
        const variant = findPaanVariant(product, setSize);
        if (!variant) return null;
        return {
            price: variant.discountedPrice,
            totalPrice: variant.discountedPrice * quantity,
        };
    }

    const rate = product.baseWeight ? getBundleDiscount(quantity) : 0;
    const totalPrice = Math.round(
        product.discountedPrice * quantity * (1 - rate)
    );

    return {
        price: Math.round(totalPrice / quantity), // average unit price
        totalPrice,
    };
};
