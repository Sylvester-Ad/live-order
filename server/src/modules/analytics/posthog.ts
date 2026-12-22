import { PostHog } from "posthog-node";

const privatePropertyName =
  /email|phone|mobile|password|token|address|location|customer|payment|account|cookie|authorization|session/i;
const identifierPattern = /^[A-Za-z0-9_-]{1,128}$/;
const anonymousDistinctIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AnalyticsEventProperties = {
  seller_registered: { creator_id: string };
  seller_logged_in: { creator_id: string };
  store_created: { creator_id: string; store_id: string };
  store_published: { creator_id: string; store_id: string };
  store_unpublished: { creator_id: string; store_id: string };
  product_created: {
    creator_id: string;
    store_id: string;
    product_id: string;
  };
  product_updated: {
    creator_id: string;
    store_id: string;
    product_id: string;
  };
  product_image_uploaded: {
    creator_id: string;
    store_id: string;
    product_id: string;
  };
  order_marked_paid: {
    creator_id: string;
    store_id: string;
    order_id: string;
  };
  order_created: { store_id: string; order_id: string; item_count: number };
};

export type AnalyticsEvent = keyof AnalyticsEventProperties;
export type SellerAnalyticsEvent = Exclude<AnalyticsEvent, "order_created">;

export type ServerAnalyticsClient = {
  capture: (message: {
    distinctId: string;
    event: string;
    properties?: Record<string, unknown>;
  }) => void | Promise<void>;
  shutdown: (timeoutMs?: number) => Promise<void>;
};

export type ServerAnalyticsConfig = {
  key?: string;
  host?: string;
};

type PropertyRule = "identifier" | "count";

const propertyAllowlist: Record<AnalyticsEvent, Record<string, PropertyRule>> = {
  seller_registered: { creator_id: "identifier" },
  seller_logged_in: { creator_id: "identifier" },
  store_created: { creator_id: "identifier", store_id: "identifier" },
  store_published: { creator_id: "identifier", store_id: "identifier" },
  store_unpublished: { creator_id: "identifier", store_id: "identifier" },
  product_created: {
    creator_id: "identifier",
    store_id: "identifier",
    product_id: "identifier",
  },
  product_updated: {
    creator_id: "identifier",
    store_id: "identifier",
    product_id: "identifier",
  },
  product_image_uploaded: {
    creator_id: "identifier",
    store_id: "identifier",
    product_id: "identifier",
  },
  order_marked_paid: {
    creator_id: "identifier",
    store_id: "identifier",
    order_id: "identifier",
  },
  order_created: {
    store_id: "identifier",
    order_id: "identifier",
    item_count: "count",
  },
};

export function sanitizeAnalyticsProperties(
  event: AnalyticsEvent,
  properties: unknown,
): Record<string, unknown> {
  if (
    typeof properties !== "object" ||
    properties === null ||
    Array.isArray(properties)
  ) {
    return {};
  }

  const allowed = propertyAllowlist[event];
  const safeProperties: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(properties)) {
    if (privatePropertyName.test(key)) continue;
    const rule = allowed[key];
    if (rule === "identifier" && typeof value === "string" && identifierPattern.test(value)) {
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

function safeHost(value: string | undefined) {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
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

export function createServerAnalytics(
  config: ServerAnalyticsConfig,
  factory: (key: string, host: string) => ServerAnalyticsClient = (key, host) =>
    new PostHog(key, {
      host,
      disableGeoip: true,
      captureTracingHeaders: false,
      readPostHogCookie: false,
      featureFlagsPollingInterval: null,
      personProfiles: "identified_only",
      requestTimeout: 2_000,
    }),
) {
  let client: ServerAnalyticsClient | undefined;

  function initialize() {
    if (client) return true;
    const key = config.key?.trim();
    const host = safeHost(config.host);
    if (!key?.startsWith("phc_") || !host) return false;

    try {
      client = factory(key, host);
      return true;
    } catch {
      client = undefined;
      return false;
    }
  }

  function capture(
    event: AnalyticsEvent,
    distinctId: string,
    properties: unknown,
  ) {
    if (!initialize() || !client) return;
    const safeProperties = sanitizeAnalyticsProperties(event, properties);

    try {
      void Promise.resolve(
        client.capture({ distinctId, event, properties: safeProperties }),
      ).catch(() => undefined);
    } catch {
      // Analytics is best-effort and must not interrupt business operations.
    }
  }

  return {
    initialize,
    isEnabled() {
      return initialize();
    },
    captureSellerEvent<Event extends SellerAnalyticsEvent>(
      event: Event,
      creatorId: string,
      properties: Omit<AnalyticsEventProperties[Event], "creator_id">,
    ) {
      if (!identifierPattern.test(creatorId)) return;
      capture(event, `creator_${creatorId}`, {
        creator_id: creatorId,
        ...properties,
      });
    },
    captureOrderCreated(
      properties: AnalyticsEventProperties["order_created"],
      visitorId?: string,
    ) {
      if (
        !identifierPattern.test(properties.store_id) ||
        !identifierPattern.test(properties.order_id) ||
        !Number.isSafeInteger(properties.item_count) ||
        properties.item_count < 0
      ) {
        return;
      }

      const distinctId =
        visitorId && anonymousDistinctIdPattern.test(visitorId)
          ? visitorId
          : `order_${properties.order_id}`;
      capture("order_created", distinctId, properties);
    },
    async shutdown(timeoutMs = 5_000) {
      if (!client) return;
      try {
        await client.shutdown(timeoutMs);
      } catch {
        // Shutdown best-effort; process termination must remain reliable.
      }
    },
  };
}

export const serverAnalytics = createServerAnalytics({
  key:
    process.env.NODE_ENV === "test"
      ? undefined
      : process.env.POSTHOG_API_KEY,
  host: process.env.POSTHOG_HOST,
});
