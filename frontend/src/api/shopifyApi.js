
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
// Converts Shopify's nested GraphQL shape → flat object used everywhere in the app.
export function normalizeProduct(node) {
  const variant = node.variants?.edges?.[0]?.node;
  const image   = node.images?.edges?.[0]?.node;
  return {
    id:              node.id,                        // "gid://shopify/Product/123"
    shopifyId:       node.id.split('/').pop(),        // "123"
    handle:          node.handle,                    // "blue-t-shirt"  ← used in URL
    variantId:       variant?.id || null,            // needed for cart mutations
    name:            node.title,
    description:     node.description     || '',
    descriptionHtml: node.descriptionHtml || '',
    imageUrl:        image?.url           || null,
    imageAlt:        image?.altText       || node.title,
    price:           parseFloat(
      variant?.price?.amount ??
      node.priceRange?.minVariantPrice?.amount ?? 0
    ),
    currency: (
      variant?.price?.currencyCode ??
      node.priceRange?.minVariantPrice?.currencyCode ?? 'USD'
    ),
    availableForSale: node.availableForSale ?? true,
    stock:            variant?.quantityAvailable ?? (node.availableForSale ? 99 : 0),
    vendor:           node.vendor || '',
    tags:             node.tags   || [],
  };
}

// ─── Shared product fields fragment (used in multiple queries) ────────────────
const PRODUCT_FIELDS = `
  id handle title description availableForSale vendor tags
  priceRange { minVariantPrice { amount currencyCode } }
  images(first: 1)   { edges { node { url altText } } }
  variants(first: 1) {
    edges { node { id price { amount currencyCode } availableForSale quantityAvailable } }
  }
`;

// ─── fetchProducts ────────────────────────────────────────────────────────────
/**
 * Paginated product list from Shopify Storefront API.
 *
 * @param {object} opts
 * @param {number}       opts.first    - page size (default 12)
 * @param {string|null}  opts.after    - cursor for next page
 * @param {string}       opts.query    - Shopify search query string e.g. "title:shirt"
 * @param {string|null}  opts.sortKey  - BEST_SELLING | PRICE | TITLE | null (no sort)
 *                                       Pass null for HOME PAGE (no sort = default order)
 * @param {boolean}      opts.reverse  - reverse the sort direction
 */
export async function fetchProducts({
  first   = 12,
  after   = null,
  query   = '',
  sortKey = null,    // null = no sort = Shopify default order (used by HomePage)
  reverse = false,
} = {}) {
  // Build query args string dynamically — only include sort if sortKey is given
  const sortArgs = sortKey
    ? `, sortKey: $sortKey, reverse: $reverse`
    : '';
  const sortVarDecl = sortKey
    ? `, $sortKey: ProductSortKeys, $reverse: Boolean`
    : '';

  const Q = `
    query Products(
      $first: Int, $after: String, $query: String ${sortVarDecl}
    ) {
      products(
        first: $first, after: $after, query: $query ${sortArgs}
      ) {
        pageInfo { hasNextPage hasPreviousPage endCursor startCursor }
        edges { node { ${PRODUCT_FIELDS} } }
      }
    }
  `;

  const vars = { first, query };
  if (after)   vars.after   = after;
  if (sortKey) vars.sortKey = sortKey;
  if (sortKey) vars.reverse = reverse;

  const data = await gql(Q, vars);
  return {
    products: data.products.edges.map(e => normalizeProduct(e.node)),
    pageInfo:  data.products.pageInfo,
  };
}

// ─── fetchProductByHandle ─────────────────────────────────────────────────────
// Used by ProductDetailPage — fetches one product by its URL handle.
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
/**
 * Fetch full Shopify product data for a list of numeric Shopify product IDs.
 * Used by ProductsPage when backend recommendations return MongoDB products
 * (which only have shopifyProductId, not handle/variantId/images).
 * This converts them into proper Shopify products so ProductCard works correctly.
 *
 * @param {string[]} shopifyProductIds - array of numeric IDs like ["12345", "67890"]
 * @returns {Promise<object[]>}  - array of normalized products
 */
export async function fetchProductsByShopifyIds(shopifyProductIds) {
  if (!shopifyProductIds?.length) return [];

  // Shopify requires GID format: "gid://shopify/Product/12345"
  const gids = shopifyProductIds.map(id => `gid://shopify/Product/${id}`);

  const Q = `
    query ProductsByIds($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Product {
          ${PRODUCT_FIELDS}
        }
      }
    }
  `;

  const data = await gql(Q, { ids: gids });

  return (data.nodes || [])
    .filter(Boolean)                       // remove nulls (deleted products)
    .map(node => normalizeProduct(node));
}

// ─── Shopify Cart (Storefront Cart API) ───────────────────────────────────────
// Functionally identical to the AJAX Cart: add, update qty, remove, apply discount.
// Uses GraphQL mutations instead of /cart/add.js because this is a headless app.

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

// Normalize raw Shopify cart → flat object the CartDrawer uses
export function normalizeCart(cart) {
  if (!cart) return null;
  return {
    id:            cart.id,
    checkoutUrl:   cart.checkoutUrl,
    subtotal:      parseFloat(cart.cost?.subtotalAmount?.amount || 0),
    total:         parseFloat(cart.cost?.totalAmount?.amount    || 0),
    currency:      cart.cost?.totalAmount?.currencyCode || 'USD',
    discountCodes: (cart.discountCodes || [])
      .filter(d => d.applicable)
      .map(d => d.code),
    items: (cart.lines?.edges || []).map(({ node }) => ({
      lineId:   node.id,
      quantity: node.quantity,
      product: {
        id:           node.merchandise.product.id,
        shopifyId:    node.merchandise.product.id.split('/').pop(),
        variantId:    node.merchandise.id,
        name:         node.merchandise.product.title,
        variantTitle: node.merchandise.title,
        price:        parseFloat(node.merchandise.price.amount),
        currency:     node.merchandise.price.currencyCode,
        imageUrl:     node.merchandise.product.images?.edges?.[0]?.node?.url || null,
      },
    })),
  };
}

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
