import type { CaptureResult, PostHogConfig } from "posthog-js";

type AnalyticsConfig = {
  key?: string;
  host?: string;
};

type AnalyticsClient = {
  init: (
    key: string,
    options: Partial<PostHogConfig>,
  ) => unknown;
  identify: (distinctId: string) => unknown;
  reset: () => unknown;
  get_distinct_id: () => string;
  capture: (event: string, properties?: Record<string, unknown>) => unknown;
};

type CustomerEventProperties = {
  store_viewed: { store_id: string };
  product_viewed: { store_id: string; product_id: string };
  product_added_to_cart: {
    store_id: string;
    product_id: string;
    cart_item_count: number;
  };
  checkout_started: { store_id: string; cart_item_count: number };
  order_viewed: { store_id: string; order_id: string };
  seller_order_viewed: { store_id: string };
};

export type CustomerAnalyticsEvent = keyof CustomerEventProperties;

const privatePropertyName =
  /email|phone|mobile|password|token|address|customer|payment|account|cookie|authorization|session/i;
const identifierPattern = /^[A-Za-z0-9_-]{1,128}$/;
const anonymousDistinctIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const customerPropertyAllowlist: Record<
  CustomerAnalyticsEvent,
  Record<string, "identifier" | "count">
> = {
  store_viewed: { store_id: "identifier" },
  product_viewed: { store_id: "identifier", product_id: "identifier" },
  product_added_to_cart: {
    store_id: "identifier",
    product_id: "identifier",
    cart_item_count: "count",
  },
  checkout_started: { store_id: "identifier", cart_item_count: "count" },
  order_viewed: { store_id: "identifier", order_id: "identifier" },
  seller_order_viewed: { store_id: "identifier" },
};
const urlProperties = [
  "$current_url",
  "$initial_current_url",
  "$referrer",
] as const;

function safeHost(value: string | undefined) {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (
      !["https:", "http:"].includes(url.protocol) ||
      (url.protocol === "http:" &&
        !["localhost", "127.0.0.1"].includes(url.hostname)) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

function sanitizeCustomerProperties(
  event: CustomerAnalyticsEvent,
  properties: unknown,
): Record<string, unknown> {
  if (
    typeof properties !== "object" ||
    properties === null ||
    Array.isArray(properties)
  ) {
    return {};
  }

  const allowed = customerPropertyAllowlist[event];
  const safeProperties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (privatePropertyName.test(key)) continue;
    const rule = allowed[key];
    if (
      rule === "identifier" &&
      typeof value === "string" &&
      identifierPattern.test(value)
    ) {
      safeProperties[key] = value;
    } else if (
      rule === "count" &&
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      safeProperties[key] = value;
    }
  }
  return safeProperties;
}

function sanitizeEvent(event: CaptureResult): CaptureResult {
  const properties = { ...event.properties };
  for (const key of Object.keys(properties)) {
    if (privatePropertyName.test(key)) delete properties[key];
  }
  for (const key of urlProperties) {
    const value = properties[key];
    if (typeof value === "string") properties[key] = value.split(/[?#]/, 1)[0];
  }
  properties.$geoip_disable = true;

  return { ...event, properties };
}

const initOptions: Partial<PostHogConfig> = {
  autocapture: false,
  capture_pageview: false,
  capture_pageleave: false,
  capture_dead_clicks: false,
  capture_performance: false,
  capture_exceptions: false,
  rageclick: false,
  disable_session_recording: true,
  disable_surveys: true,
  disable_web_experiments: true,
  advanced_disable_flags: true,
  persistence: "localStorage",
  person_profiles: "identified_only",
  property_denylist: [
    "email",
    "phone",
    "mobile",
    "password",
    "token",
    "address",
    "customer",
    "customerName",
    "customerPhone",
    "deliveryLocation",
    "payment",
    "accountNumber",
    "cookie",
    "authorization",
    "session",
    "$current_url",
    "$initial_current_url",
    "$referrer",
  ],
  before_send: sanitizeEvent,
};

export function createAnalytics(
  loadClient: () => Promise<AnalyticsClient>,
  config: AnalyticsConfig,
) {
  let client: AnalyticsClient | undefined;
  let initialization: Promise<boolean> | undefined;

  function initialize(): Promise<boolean> {
    if (client) return Promise.resolve(true);
    if (initialization) return initialization;

    const key = config.key?.trim();
    const host = safeHost(config.host);
    if (!key?.startsWith("phc_") || !host) return Promise.resolve(false);

    initialization = loadClient()
      .then((loadedClient) => {
        loadedClient.init(key, { ...initOptions, api_host: host });
        client = loadedClient;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        if (!client) initialization = undefined;
      });

    return initialization;
  }

  async function withClient(action: (loadedClient: AnalyticsClient) => void) {
    try {
      if (await initialize()) {
        if (client) action(client);
      }
    } catch {
      // Analytics is best-effort and must not interrupt application behavior.
    }
  }

  return {
    initialize,
    identifyCreator(creatorId: string) {
      if (!identifierPattern.test(creatorId)) return Promise.resolve();
      return withClient((loadedClient) => {
        const distinctId = `creator_${creatorId}`;
        const currentDistinctId = loadedClient.get_distinct_id();
        if (currentDistinctId === distinctId) return;
        loadedClient.reset();
        loadedClient.identify(distinctId);
      });
    },
    resetIdentity() {
      return withClient((loadedClient) => loadedClient.reset());
    },
    captureCustomerEvent<Event extends CustomerAnalyticsEvent>(
      event: Event,
      properties: CustomerEventProperties[Event],
    ) {
      const safeProperties = sanitizeCustomerProperties(event, properties);
      if (Object.keys(safeProperties).length === 0) return Promise.resolve();
      return withClient((loadedClient) => {
        if (loadedClient.get_distinct_id().startsWith("creator_")) {
          loadedClient.reset();
        }
        loadedClient.capture(event, safeProperties);
      });
    },
    captureSellerOrderViewed(creatorId: string, storeId: string) {
      if (
        !identifierPattern.test(creatorId) ||
        !identifierPattern.test(storeId)
      ) {
        return Promise.resolve();
      }

      const safeProperties = sanitizeCustomerProperties("seller_order_viewed", {
        store_id: storeId,
      });
      return withClient((loadedClient) => {
        const distinctId = `creator_${creatorId}`;
        if (loadedClient.get_distinct_id() !== distinctId) {
          loadedClient.reset();
          loadedClient.identify(distinctId);
        }
        loadedClient.capture("seller_order_viewed", safeProperties);
      });
    },
    getAnonymousDistinctId() {
      const distinctId = client?.get_distinct_id();
      return distinctId &&
        !distinctId.startsWith("creator_") &&
        anonymousDistinctIdPattern.test(distinctId)
        ? distinctId
        : undefined;
    },
  };
}

export const analytics = createAnalytics(
  async () => {
    const module = await import("posthog-js");
    return module.default;
  },
  {
    key: import.meta.env.VITE_POSTHOG_KEY,
    host: import.meta.env.VITE_POSTHOG_HOST,
  },
);
