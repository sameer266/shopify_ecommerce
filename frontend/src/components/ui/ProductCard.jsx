import { Link } from 'react-router-dom';
import { HiOutlineShoppingBag } from 'react-icons/hi';
import useCartStore from '../../store/cartStore';
import DiscountBadge from './DiscountBadge';
import toast from 'react-hot-toast';

// discounts: array of discount objects that specifically apply to this product
export default function ProductCard({ product, discounts = [] }) {
  const { addItem, openCart, loading } = useCartStore();

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await addItem(product, 1);
      toast.success(`${product.name} added to cart`);
      openCart();
    } catch {
      toast.error('Could not add to cart. Please try again.');
    }
  };

  const isOutOfStock = !product.availableForSale || product.stock === 0;

  // Show up to 2 discount badges on the card to keep it tidy
  const visibleDiscounts = discounts.slice(0, 2);

  return (
    <Link
      to={`/products/${product.handle}`}
      className="group bg-white rounded-xl border border-slate-100 hover:border-slate-200 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col"
    >
      {/* Image */}
      <div className="aspect-[4/3] bg-gradient-to-br from-slate-100 to-slate-200 relative overflow-hidden">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.imageAlt || product.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-300">
            <HiOutlineShoppingBag size={40} />
          </div>
        )}

        {/* Out of stock badge */}
        {isOutOfStock && (
          <span className="absolute top-2 left-2 text-xs font-semibold bg-red-500 text-white px-2 py-0.5 rounded-full">
            Out of Stock
          </span>
        )}

        {/* Product-specific discount badges — top-right corner of image */}
        {!isOutOfStock && visibleDiscounts.length > 0 && (
          <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
            {visibleDiscounts.map(d => (
              <DiscountBadge key={d._id} discount={d} />
            ))}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4 flex flex-col flex-1 gap-2">
        <p className="text-xs text-slate-400 uppercase tracking-wide truncate">
          {product.vendor || product.tags?.[0] || 'Product'}
        </p>

        <h3 className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug">
          {product.name}
        </h3>

        {/* Structured Discount Code Section */}
        {!isOutOfStock && visibleDiscounts.length > 0 && (
          <div className="mt-1 space-y-1">
            {visibleDiscounts.map((d) => (
              <div
                key={d._id}
                className="bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5"
              >
                <span className="text-xs text-slate-500 font-medium">
                  Code:
                </span>{' '}
                <span className="text-xs font-semibold text-slate-700">
                  {d.code || d.name}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-auto pt-2">
          <span className="text-base font-bold text-slate-900">
            NPR {product.price.toFixed(2)}
          </span>

          <button
            onClick={handleAdd}
            disabled={isOutOfStock || loading}
            className={`p-2 rounded-lg text-white transition-colors ${isOutOfStock || loading
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
              : 'bg-slate-800 hover:bg-slate-900 active:scale-95'
              }`}
            aria-label="Add to cart"
          >
            <HiOutlineShoppingBag size={16} />
          </button>
        </div>
      </div>
    </Link>
  );
}
