/**
 * cartStore.js
 *
 * Manages cart state using the Shopify Storefront Cart API.
 * The cart lives in Shopify — we only cache the cart ID in localStorage
 * so the cart persists across page reloads without duplicate state.
 *
 * Flow:
 *   First addItem → createCart() in Shopify → save cartId to localStorage
 *   Next addItem  → addToCart(cartId, ...) using saved cartId
 *   Page reload   → loadCart(cartId) from Shopify on mount
 */

import { create } from 'zustand';
import {
  createCart,
  fetchCart,
  addToCart,
  updateCartLine,
  removeFromCart,
  applyDiscountCode,
} from '../api/shopifyApi';

const CART_ID_KEY = 'shopify_cart_id';

const useCartStore = create((set, get) => ({
  // ─── State ────────────────────────────────────────────────
  cartId:      localStorage.getItem(CART_ID_KEY) || null,
  checkoutUrl: null,
  items:       [],        // normalized cart lines from Shopify
  subtotal:    0,
  total:       0,
  currency:    'USD',
  discountCodes: [],
  isOpen:      false,
  loading:     false,

  // ─── Drawer ───────────────────────────────────────────────
  openCart:  () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),

  // ─── Load existing cart from Shopify on app start ─────────
  loadCart: async () => {
    const cartId = get().cartId;
    if (!cartId) return;
    try {
      const cart = await fetchCart(cartId);
      if (!cart) {
        // Cart expired in Shopify — reset
        localStorage.removeItem(CART_ID_KEY);
        set({ cartId: null, items: [], subtotal: 0, total: 0 });
        return;
      }
      set({
        checkoutUrl:   cart.checkoutUrl,
        items:         cart.items,
        subtotal:      cart.subtotal,
        total:         cart.total,
        currency:      cart.currency,
        discountCodes: cart.discountCodes,
      });
    } catch {
      // Cart may have expired — silently reset
      localStorage.removeItem(CART_ID_KEY);
      set({ cartId: null, items: [] });
    }
  },

  // ─── Add product to cart ──────────────────────────────────
  // product must have `variantId` (Shopify ProductVariant GID)
  addItem: async (product, quantity = 1) => {
    if (!product.variantId) {
      console.error('addItem: product is missing variantId', product);
      return;
    }
    set({ loading: true });
    try {
      const line = { merchandiseId: product.variantId, quantity };
      let cart;

      const cartId = get().cartId;
      if (!cartId) {
        // First item — create a brand new Shopify cart
        cart = await createCart([line]);
        localStorage.setItem(CART_ID_KEY, cart.id);
        set({ cartId: cart.id });
      } else {
        cart = await addToCart(cartId, [line]);
      }

      set({
        items:         cart.items,
        checkoutUrl:   cart.checkoutUrl,
        subtotal:      cart.subtotal,
        total:         cart.total,
        discountCodes: cart.discountCodes,
        loading:       false,
      });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── Update quantity of a line ────────────────────────────
  // lineId is node.id from the cart lines (not variantId)
  updateQuantity: async (lineId, quantity) => {
    const cartId = get().cartId;
    if (!cartId) return;

    if (quantity < 1) return get().removeItem(lineId);

    set({ loading: true });
    try {
      const cart = await updateCartLine(cartId, lineId, quantity);
      set({
        items:    cart.items,
        subtotal: cart.subtotal,
        total:    cart.total,
        loading:  false,
      });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── Remove a line from cart ──────────────────────────────
  removeItem: async (lineId) => {
    const cartId = get().cartId;
    if (!cartId) return;

    set({ loading: true });
    try {
      const cart = await removeFromCart(cartId, [lineId]);
      set({
        items:    cart.items,
        subtotal: cart.subtotal,
        total:    cart.total,
        loading:  false,
      });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── Apply a discount code ────────────────────────────────
  applyDiscount: async (code) => {
    const cartId = get().cartId;
    if (!cartId) throw new Error('No active cart');

    const cart = await applyDiscountCode(cartId, code);
    const applied = cart.discountCodes;

    set({
      items:         cart.items,
      subtotal:      cart.subtotal,
      total:         cart.total,
      discountCodes: applied,
    });

    // Return whether the code was actually applied
    return applied.includes(code);
  },

  // ─── Clear cart (after order placed) ─────────────────────
  clearCart: () => {
    localStorage.removeItem(CART_ID_KEY);
    set({
      cartId:      null,
      checkoutUrl: null,
      items:       [],
      subtotal:    0,
      total:       0,
      discountCodes: [],
    });
  },

  // ─── Merge guest cart after login ─────────────────────────
  // After login, the same Shopify cart is reused because
  // the cartId is already stored in localStorage.
  // Just reload from Shopify to refresh the UI.
  mergeCart: async () => {
    await get().loadCart();
  },

  // ─── Helpers ──────────────────────────────────────────────
  get itemCount() {
    return get().items.reduce((s, i) => s + i.quantity, 0);
  },
}));

export default useCartStore;
