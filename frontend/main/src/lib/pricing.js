// For display only. The backend calculates the amount charged.
// Keep these rates the same as the backend utils/pricing.js
export const getLineTotal = (unitPrice, quantity, isWeightProduct) => {
  const rate = !isWeightProduct
    ? 0
    : quantity >= 3
      ? 0.1
      : quantity === 2
        ? 0.05
        : 0;
  return Math.round(unitPrice * quantity * (1 - rate));
};
