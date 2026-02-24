/**
 * shopifyApi.js
 * All Shopify communication for the frontend.
 *
 * Storefront API  → products (read-only, public)
 * Storefront Cart API → cart mutations (headless AJAX Cart equivalent)
 */

const DOMAIN   = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN;
const TOKEN    = import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN;
const VERSION  = import.meta.env.VITE_SHOPIFY_STOREFRONT_API_VERSION || '2026-01';
const ENDPOINT = `https://${DOMAIN}/api/${VERSION}/graphql.json`;

// ─── Core GraphQL helper ──────────────────────────────────────────────────────
async function gql(query, variables = {}) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Shopify API error ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json.data;
}

// ─── Product normalizer ───────────────────────────────────────────────────────
export function normalizeProduct(node) {
  const firstVariantNode = node.variants?.edges?.[0]?.node;
  const image            = node.images?.edges?.[0]?.node;

  // Normalize ALL variants (populated by fetchProductByHandle)
  const variants = (node.variants?.edges || []).map(({ node: v }) => ({
    id:              v.id,                           // GID e.g. gid://shopify/ProductVariant/123
    numericId:       v.id.split('/').pop(),          // numeric string
    title:           v.title || 'Default Title',
    availableForSale: v.availableForSale ?? true,
    stock:           v.quantityAvailable ?? (v.availableForSale ? 99 : 0),
    price:           parseFloat(v.price?.amount ?? 0),
    currency:        v.price?.currencyCode ?? 'USD',
    // selectedOptions is an array like [{ name: 'Size', value: 'M' }, ...]
    options:         v.selectedOptions || [],
  }));

  return {
    id:              node.id,
    shopifyId:       node.id.split('/').pop(),   // numeric string "123456"
    handle:          node.handle,               // used in URL /products/:handle
    variantId:       firstVariantNode?.id || null,  // GID – first variant (default)
    // All normalized variants — used by ProductDetailPage for option selector
    variants,
    name:            node.title,
    description:     node.description     || '',
    descriptionHtml: node.descriptionHtml || '',
    imageUrl:        image?.url           || null,
    imageAlt:        image?.altText       || node.title,
    price: parseFloat(
      firstVariantNode?.price?.amount ??
      node.priceRange?.minVariantPrice?.amount ?? 0
    ),
    currency: (
      firstVariantNode?.price?.currencyCode ??
      node.priceRange?.minVariantPrice?.currencyCode ?? 'USD'
    ),
    availableForSale: node.availableForSale ?? true,
    stock:            firstVariantNode?.quantityAvailable ?? (node.availableForSale ? 99 : 0),
    vendor:           node.vendor || '',
    tags:             node.tags   || [],
  };
}

// ─── Shared product fields ────────────────────────────────────────────────────
const PRODUCT_FIELDS = `
  id handle title description availableForSale vendor tags
  priceRange { minVariantPrice { amount currencyCode } }
  images(first: 1)   { edges { node { url altText } } }
  variants(first: 1) {
    edges { node { id price { amount currencyCode } availableForSale quantityAvailable } }
  }
`;

// ─── fetchProducts ────────────────────────────────────────────────────────────
export async function fetchProducts({
  first   = 12,
  after   = null,
  query   = '',
  sortKey = null,   // null = no sort (Shopify default) — used by HomePage
  reverse = false,
} = {}) {
  const sortArgs    = sortKey ? `, sortKey: $sortKey, reverse: $reverse` : '';
  const sortVarDecl = sortKey ? `, $sortKey: ProductSortKeys, $reverse: Boolean` : '';

  const Q = `
    query Products($first: Int, $after: String, $query: String ${sortVarDecl}) {
      products(first: $first, after: $after, query: $query ${sortArgs}) {
        pageInfo { hasNextPage hasPreviousPage endCursor startCursor }
        edges { node { ${PRODUCT_FIELDS} } }
      }
    }
  `;

  const vars = { first, query };
  if (after)   vars.after   = after;
  if (sortKey) { vars.sortKey = sortKey; vars.reverse = reverse; }

  const data = await gql(Q, vars);
  return {
    products: data.products.edges.map(e => normalizeProduct(e.node)),
    pageInfo:  data.products.pageInfo,
  };
}

// ─── fetchProductByHandle ─────────────────────────────────────────────────────
export async function fetchProductByHandle(handle) {
  const Q = `
    query Product($handle: String!) {
      product(handle: $handle) {
        id handle title description descriptionHtml availableForSale vendor tags
        priceRange { minVariantPrice { amount currencyCode } }
        images(first: 6) { edges { node { url altText } } }
        variants(first: 20) {
          edges {
            node {
              id title availableForSale quantityAvailable
              price { amount currencyCode }
              selectedOptions { name value }
            }
          }
        }
      }
    }
  `;
  const data = await gql(Q, { handle });
  return data.product ? normalizeProduct(data.product) : null;
}

// ─── fetchProductsByShopifyIds ────────────────────────────────────────────────
export async function fetchProductsByShopifyIds(shopifyProductIds) {
  if (!shopifyProductIds?.length) return [];
  const gids = shopifyProductIds.map(id => `gid://shopify/Product/${id}`);
  const Q = `
    query ProductsByIds($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Product { ${PRODUCT_FIELDS} }
      }
    }
  `;
  const data = await gql(Q, { ids: gids });
  return (data.nodes || []).filter(Boolean).map(node => normalizeProduct(node));
}

// ─── Cart fragment (shared by all cart mutations) ─────────────────────────────
const CART_FRAGMENT = `
  fragment CartFields on Cart {
    id checkoutUrl
    cost {
      subtotalAmount { amount currencyCode }
      totalAmount    { amount currencyCode }
    }
    discountCodes { code applicable }
    lines(first: 100) {
      edges {
        node {
          id quantity
          cost { totalAmount { amount currencyCode } }
          merchandise {
            ... on ProductVariant {
              id title
              price { amount currencyCode }
              product {
                id title
                images(first: 1) { edges { node { url altText } } }
              }
            }
          }
        }
      }
    }
  }
`;

// ─── normalizeCart ────────────────────────────────────────────────────────────
// Maps Shopify cart → flat object the store/UI uses.
// IMPORTANT: each item has `lineId` (Shopify cart line ID).
//            removeItem / updateQuantity must use lineId, NOT product id.
export function normalizeCart(cart) {
  if (!cart) return null;
  return {
    id:            cart.id,
    checkoutUrl:   cart.checkoutUrl,
    subtotal:      parseFloat(cart.cost?.subtotalAmount?.amount || 0),
    total:         parseFloat(cart.cost?.totalAmount?.amount    || 0),
    currency:      cart.cost?.totalAmount?.currencyCode || 'USD',
    // Only codes Shopify confirmed as applicable
    discountCodes: (cart.discountCodes || []).filter(d => d.applicable).map(d => d.code),
    items: (cart.lines?.edges || []).map(({ node }) => ({
      lineId:   node.id,          // ← cart line ID; use this for remove/update
      quantity: node.quantity,
      product: {
        id:           node.merchandise.product.id,               // GID
        shopifyId:    node.merchandise.product.id.split('/').pop(), // numeric string
        variantId:    node.merchandise.id,                       // GID
        // numeric variant ID — extracted when building checkout payload
        variantNumericId: node.merchandise.id.split('/').pop(),
        name:         node.merchandise.product.title,
        variantTitle: node.merchandise.title,
        price:        parseFloat(node.merchandise.price.amount),
        currency:     node.merchandise.price.currencyCode,
        imageUrl:     node.merchandise.product.images?.edges?.[0]?.node?.url || null,
      },
    })),
  };
}

// ─── Cart mutations ───────────────────────────────────────────────────────────

export async function createCart(lines = []) {
  const Q = `
    mutation cartCreate($input: CartInput!) {
      cartCreate(input: $input) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { input: { lines } });
  if (data.cartCreate.userErrors?.length)
    throw new Error(data.cartCreate.userErrors[0].message);
  return normalizeCart(data.cartCreate.cart);
}

export async function fetchCart(cartId) {
  const Q = `
    query GetCart($cartId: ID!) {
      cart(id: $cartId) { ...CartFields }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { cartId });
  return normalizeCart(data.cart);
}

export async function addToCart(cartId, lines) {
  const Q = `
    mutation cartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { cartId, lines });
  if (data.cartLinesAdd.userErrors?.length)
    throw new Error(data.cartLinesAdd.userErrors[0].message);
  return normalizeCart(data.cartLinesAdd.cart);
}

export async function updateCartLine(cartId, lineId, quantity) {
  const Q = `
    mutation cartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { cartId, lines: [{ id: lineId, quantity }] });
  return normalizeCart(data.cartLinesUpdate.cart);
}

export async function removeFromCart(cartId, lineIds) {
  const Q = `
    mutation cartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { cartId, lineIds });
  return normalizeCart(data.cartLinesRemove.cart);
}

// Apply a discount code to the Shopify cart
export async function applyDiscountCode(cartId, code) {
  const Q = `
    mutation cartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) {
      cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  const data = await gql(Q, { cartId, discountCodes: [code] });
  return normalizeCart(data.cartDiscountCodesUpdate.cart);
}

// Clear ALL discount codes from the Shopify cart (remove discount)
export async function clearDiscountCodes(cartId) {
  const Q = `
    mutation cartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) {
      cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
        cart { ...CartFields }
        userErrors { field message }
      }
    }
    ${CART_FRAGMENT}
  `;
  // Empty array = clear all discount codes
  const data = await gql(Q, { cartId, discountCodes: [] });
  return normalizeCart(data.cartDiscountCodesUpdate.cart);
}
