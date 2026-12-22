import { describe, expect, it, vi } from "vitest";
import type { CaptureResult, PostHogConfig } from "posthog-js";
import { createAnalytics } from "../../src/lib/analytics";

const anonymousId = "e596a9cb-33bb-4a47-ae37-2b93904c6588";
const resetAnonymousIds = [
  "bca78d39-a815-4b6c-9367-800067417be1",
  "a6dad0f6-7ae5-4db9-9aae-55b65eed495b",
  "4926896d-f66d-4c27-82bb-976b6956d592",
  "af943664-b895-4b97-bc79-f77106a653f3",
] as const;

function createClient() {
  let distinctId = anonymousId;
  let resetCount = 0;
  const client = {
    init: vi.fn((key: string, options: Partial<PostHogConfig>) => {
      void key;
      void options;
    }),
    identify: vi.fn((id: string) => {
      distinctId = id;
    }),
    reset: vi.fn(() => {
      distinctId =
        resetAnonymousIds[resetCount] ??
        "5f35a69d-5b58-462b-8dd1-f3f36d3bd0e5";
      resetCount += 1;
    }),
    get_distinct_id: vi.fn(() => distinctId),
    capture: vi.fn((event: string, properties?: Record<string, unknown>) => {
      void event;
      void properties;
    }),
  };
  return client;
}

function createAnalyticsFor(client = createClient(), config = {
  key: "phc_test-project-key",
  host: "https://us.i.posthog.com",
}) {
  const loadClient = vi.fn(async () => client);
  return { analytics: createAnalytics(loadClient, config), client, loadClient };
}

describe("frontend analytics", () => {
  it("does not load or initialize the SDK without valid configuration", async () => {
    const client = createClient();
    const loadClient = vi.fn(async () => client);
    const analytics = createAnalytics(loadClient, {
      key: "",
      host: "https://us.i.posthog.com",
    });

    await expect(analytics.initialize()).resolves.toBe(false);
    expect(loadClient).not.toHaveBeenCalled();
    expect(client.init).not.toHaveBeenCalled();
  });

  it("loads the SDK asynchronously and initializes it only once", async () => {
    const { analytics, client, loadClient } = createAnalyticsFor();

    await expect(analytics.initialize()).resolves.toBe(true);
    await expect(analytics.initialize()).resolves.toBe(true);
    expect(loadClient).toHaveBeenCalledOnce();
    expect(client.init).toHaveBeenCalledExactlyOnceWith(
      "phc_test-project-key",
      expect.objectContaining({
        api_host: "https://us.i.posthog.com",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        disable_surveys: true,
        persistence: "localStorage",
      }),
    );
  });

  it("defers SDK loading until an analytics action is requested", async () => {
    const { analytics, client, loadClient } = createAnalyticsFor();

    expect(loadClient).not.toHaveBeenCalled();
    await analytics.captureCustomerEvent("store_viewed", { store_id: "store-1" });

    expect(loadClient).toHaveBeenCalledOnce();
    expect(client.capture).toHaveBeenCalledExactlyOnceWith("store_viewed", {
      store_id: "store-1",
    });
  });

  it("keeps anonymous browsing separate through seller login, logout, and account switching", async () => {
    const { analytics, client } = createAnalyticsFor();

    await analytics.captureCustomerEvent("store_viewed", { store_id: "store-1" });
    const firstAnonymousId = analytics.getAnonymousDistinctId();
    expect(firstAnonymousId).toBe(anonymousId);
    await analytics.captureCustomerEvent("product_viewed", {
      store_id: "store-1",
      product_id: "product-1",
    });
    expect(client.capture.mock.calls.map(([event]) => event)).toEqual([
      "store_viewed",
      "product_viewed",
    ]);

    await analytics.identifyCreator("seller-a");
    expect(client.get_distinct_id()).toBe("creator_seller-a");
    expect(analytics.getAnonymousDistinctId()).toBeUndefined();

    await analytics.resetIdentity();
    const afterSellerALogout = analytics.getAnonymousDistinctId();
    expect(afterSellerALogout).toBe("a6dad0f6-7ae5-4db9-9aae-55b65eed495b");
    await analytics.identifyCreator("seller-b");
    expect(client.get_distinct_id()).toBe("creator_seller-b");

    const resetsBeforeStoreSwitch = client.reset.mock.calls.length;
    await analytics.identifyCreator("seller-b");
    expect(client.reset).toHaveBeenCalledTimes(resetsBeforeStoreSwitch);

    await analytics.resetIdentity();
    const afterSellerBLogout = analytics.getAnonymousDistinctId();
    expect(afterSellerBLogout).toBe("af943664-b895-4b97-bc79-f77106a653f3");
    await analytics.captureCustomerEvent("store_viewed", { store_id: "store-2" });
    expect(analytics.getAnonymousDistinctId()).toBe(afterSellerBLogout);
    expect(client.get_distinct_id()).not.toContain("seller-");

    expect(client.capture.mock.calls.at(-1)?.[0]).toBe("store_viewed");
    expect(firstAnonymousId).not.toBe(afterSellerALogout);
  });

  it("keeps Seller B identity unchanged when Stores change and emits seller order views under Creator identity", async () => {
    const { analytics, client } = createAnalyticsFor();

    await analytics.identifyCreator("seller-b");
    await analytics.captureSellerOrderViewed("seller-b", "store-1");
    const resets = client.reset.mock.calls.length;
    await analytics.captureSellerOrderViewed("seller-b", "store-2");

    expect(client.get_distinct_id()).toBe("creator_seller-b");
    expect(client.reset).toHaveBeenCalledTimes(resets);
    expect(client.capture.mock.calls).toEqual([
      ["seller_order_viewed", { store_id: "store-1" }],
      ["seller_order_viewed", { store_id: "store-2" }],
    ]);
  });

  it("filters unknown, sensitive, nested, array, null, and unexpected customer properties", async () => {
    const { analytics, client } = createAnalyticsFor();
    const untrustedProperties = {
      store_id: "store-1",
      product_id: "product-1",
      cart_item_count: 2,
      customerPhone: "+233000000000",
      order_notes: "Call me",
      customer: { phone: "+233000000000" },
      items: [{ product_id: "product-1", quantity: 2 }],
      unexpected: null,
    };

    await analytics.captureCustomerEvent(
      "product_added_to_cart",
      untrustedProperties,
    );

    expect(client.capture).toHaveBeenCalledExactlyOnceWith(
      "product_added_to_cart",
      {
        store_id: "store-1",
        product_id: "product-1",
        cart_item_count: 2,
      },
    );
  });

  it("sanitizes PostHog URLs and sensitive properties", async () => {
    const { analytics, client } = createAnalyticsFor();
    await analytics.initialize();
    const [, options] = client.init.mock.calls[0] ?? [];
    const beforeSend = options?.before_send;
    expect(beforeSend).toBeTypeOf("function");

    const event = beforeSend?.({
      event: "$identify",
      properties: {
        $current_url: "https://liveorder.site/store?phone=secret#fragment",
        customerPhone: "+233000000000",
        creator_id: "creator-id-123",
      },
    } as CaptureResult);

    expect(event?.properties).toEqual({
      $current_url: "https://liveorder.site/store",
      creator_id: "creator-id-123",
      $geoip_disable: true,
    });
    expect(
      beforeSend?.({ event: "store_viewed" } as CaptureResult)?.properties,
    ).toEqual({ $geoip_disable: true });
  });

  it("safely isolates SDK loading, initialization, and capture failures", async () => {
    const client = createClient();
    client.init.mockImplementation(() => {
      throw new Error("offline");
    });
    const analytics = createAnalytics(async () => client, {
      key: "phc_test-project-key",
      host: "https://us.i.posthog.com",
    });

    await expect(analytics.initialize()).resolves.toBe(false);
    await expect(analytics.identifyCreator("seller-a")).resolves.toBeUndefined();
    await expect(analytics.resetIdentity()).resolves.toBeUndefined();

    const failingLoader = createAnalytics(
      async () => {
        throw new Error("chunk unavailable");
      },
      { key: "phc_test-project-key", host: "https://us.i.posthog.com" },
    );
    await expect(failingLoader.initialize()).resolves.toBe(false);
    await expect(
      failingLoader.captureCustomerEvent("store_viewed", { store_id: "store-1" }),
    ).resolves.toBeUndefined();
  });
});
