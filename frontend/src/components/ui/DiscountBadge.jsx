// Simple badge showing discount on product cards / detail pages
export default function DiscountBadge({ discount }) {
  if (!discount) return null;
  const label =
    discount.discountType === 'percentage' ? `${discount.value}% OFF`
      : discount.discountType === 'fixed' ? `NPR ${discount.value} OFF`
        : 'Free Shipping';

  return (
    <span className="inline-flex items-center bg-green-100 text-green-800 text-xs font-semibold px-2 py-0.5 rounded-full">
      {label}
    </span>
  );
}
