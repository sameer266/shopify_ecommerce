/**
 * cartStore.js
 *
 * State shape:
 *   cartId            – Shopify cart GID (persisted to localStorage)
 *   items             – [{ lineId, quantity, product }]  ← lineId used for remove/update
 *   subtotal          – pre-discount total (from Shopify)
 *   total             – post-discount total (from Shopify)
 *   discountCodes     – ['CODE'] — codes Shopify confirmed as applicable
 *   appliedDiscountData – { code, discountType, value } from backend validation
 *                         persisted to localStorage so it survives page reload
 *   checkoutUrl       – Shopify hosted checkout URL
 *   isOpen            – cart drawer open state
 *   loading           – mutation in flight
 */

import { create } from 'zustand';
import {
  createCart,
  fetchCart,
  addToCart,
  updateCartLine,
  removeFromCart,
  applyDiscountCode,
  clearDiscountCodes,
} from '../api/shopifyApi';

const CART_ID_KEY      = 'shopify_cart_id';
const DISCOUNT_DATA_KEY = 'shopify_discount_data';

const loadDiscountData = () => {
  try { return JSON.parse(localStorage.getItem(DISCOUNT_DATA_KEY)) || null; }
  catch { return null; }
};

const useCartStore = create((set, get) => ({
  // ─── State ───────────────────────────────────────────────
  cartId:             localStorage.getItem(CART_ID_KEY) || null,
  checkoutUrl:        null,
  items:              [],
  subtotal:           0,
  total:              0,
  currency:           'USD',
  discountCodes:      [],
  appliedDiscountData: loadDiscountData(),  // { code, discountType, value }
  isOpen:             false,
  loading:            false,

  // ─── Drawer ──────────────────────────────────────────────
  openCart:  () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),

  // ─── Load existing Shopify cart on mount ─────────────────
  loadCart: async () => {
    const cartId = get().cartId;
    if (!cartId) return;
    try {
      const cart = await fetchCart(cartId);
      if (!cart) {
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
      localStorage.removeItem(CART_ID_KEY);
      set({ cartId: null, items: [] });
    }
  },

  // ─── addItem ─────────────────────────────────────────────
  // product must have `variantId` (Shopify ProductVariant GID)
  addItem: async (product, quantity = 1) => {
    if (!product.variantId) {
      console.error('[cartStore] addItem: product missing variantId', product);
      return;
    }
    set({ loading: true });
    try {
      const line   = { merchandiseId: product.variantId, quantity };
      const cartId = get().cartId;
      let cart;
      if (!cartId) {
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
        currency:      cart.currency,
        discountCodes: cart.discountCodes,
        loading:       false,
      });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── updateQuantity ──────────────────────────────────────
  // lineId = cart line GID (node.id from Shopify cart lines)
  updateQuantity: async (lineId, quantity) => {
    const cartId = get().cartId;
    if (!cartId || !lineId) return;
    if (quantity < 1) return get().removeItem(lineId);
    set({ loading: true });
    try {
      const cart = await updateCartLine(cartId, lineId, quantity);
      set({ items: cart.items, subtotal: cart.subtotal, total: cart.total, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── removeItem ──────────────────────────────────────────
  // lineId = cart line GID  (NOT product id / variantId)
  removeItem: async (lineId) => {
    const cartId = get().cartId;
    if (!cartId || !lineId) return;
    set({ loading: true });
    try {
      const cart = await removeFromCart(cartId, [lineId]);
      set({ items: cart.items, subtotal: cart.subtotal, total: cart.total, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // ─── applyDiscount ───────────────────────────────────────
  // code        – discount code string
  // discountData – { code, discountType, value } from backend validation
  //               stored in localStorage so it survives page reload
  applyDiscount: async (code, discountData = null) => {
    const cartId = get().cartId;
    if (!cartId) throw new Error('No active cart');
    const cart    = await applyDiscountCode(cartId, code);
    const applied = cart.discountCodes;          // codes Shopify confirmed
    const wasApplied = applied.includes(code);

    if (wasApplied && discountData) {
      localStorage.setItem(DISCOUNT_DATA_KEY, JSON.stringify(discountData));
    }
    set({
      items:               cart.items,
      subtotal:            cart.subtotal,
      total:               cart.total,
      discountCodes:       applied,
      appliedDiscountData: wasApplied ? discountData : get().appliedDiscountData,
    });
    return wasApplied;
  },

  // ─── removeDiscount ──────────────────────────────────────
  // Clears discount codes from Shopify cart and wipes stored data
  removeDiscount: async () => {
    const cartId = get().cartId;
    localStorage.removeItem(DISCOUNT_DATA_KEY);
    if (!cartId) {
      set({ discountCodes: [], appliedDiscountData: null });
      return;
    }
    try {
      const cart = await clearDiscountCodes(cartId);
      set({
        items:               cart.items,
        subtotal:            cart.subtotal,
        total:               cart.total,
        discountCodes:       [],
        appliedDiscountData: null,
      });
    } catch {
      // Even on error, clear UI state
      set({ discountCodes: [], appliedDiscountData: null });
    }
  },

  // ─── clearCart ───────────────────────────────────────────
  clearCart: () => {
    localStorage.removeItem(CART_ID_KEY);
    localStorage.removeItem(DISCOUNT_DATA_KEY);
    set({
      cartId:              null,
      checkoutUrl:         null,
      items:               [],
      subtotal:            0,
      total:               0,
      discountCodes:       [],
      appliedDiscountData: null,
    });
  },

  // ─── mergeCart — called after login ──────────────────────
  // Same Shopify cart (cartId in localStorage) is reused across sessions.
  mergeCart: async () => { await get().loadCart(); },

  // ─── Helpers ─────────────────────────────────────────────
  get itemCount() {
    return get().items.reduce((s, i) => s + i.quantity, 0);
  },
}));

export default useCartStore;
