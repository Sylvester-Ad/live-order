import { describe, expect, it, vi } from "vitest";
import {
  createServerAnalytics,
  sanitizeAnalyticsProperties,
  type ServerAnalyticsClient,
} from "../../src/modules/analytics/posthog.js";

function createClient(): ServerAnalyticsClient & {
  capture: ReturnType<typeof vi.fn>;
  shutdown: ReturnType<typeof vi.fn>;
} {
  return {
    capture: vi.fn(),
    shutdown: vi.fn().mockResolvedValue(undefined),
  };
}

describe("server analytics foundation", () => {
  it("stays disabled without valid project configuration", () => {
    const factory = vi.fn();
    const analytics = createServerAnalytics(
      { key: "", host: "https://us.i.posthog.com" },
      factory,
    );

    expect(analytics.isEnabled()).toBe(false);
    expect(factory).not.toHaveBeenCalled();
  });

  it("initializes once and reuses the client", () => {
    const client = createClient();
    const factory = vi.fn(() => client);
    const analytics = createServerAnalytics(
      { key: "phc_test-project-key", host: "https://eu.i.posthog.com" },
      factory,
    );

    expect(analytics.isEnabled()).toBe(true);
    expect(analytics.isEnabled()).toBe(true);
    expect(factory).toHaveBeenCalledExactlyOnceWith(
      "phc_test-project-key",
      "https://eu.i.posthog.com",
    );
  });

  it("accepts only explicitly allowed scalar properties", () => {
    const properties = sanitizeAnalyticsProperties("product_created", {
      creator_id: "creator_123",
      store_id: "store_123",
      product_id: "product_123",
      product_name: "Personal data in free text",
      customerPhone: "+233000000000",
      address: "Accra",
      password: "secret",
      metadata: { email: "private@example.com" },
      items: [{ product_id: "product_123" }],
      null_value: null,
      unexpected_number: Number.NaN,
    });

    expect(properties).toEqual({
      creator_id: "creator_123",
      store_id: "store_123",
      product_id: "product_123",
    });
  });

  it("rejects unexpected scalar values and nested data for otherwise allowed fields", () => {
    expect(
      sanitizeAnalyticsProperties("order_created", {
        store_id: null,
        order_id: ["order_123"],
        item_count: { total: 3 },
      }),
    ).toEqual({});

    expect(
      sanitizeAnalyticsProperties("order_created", {
        store_id: "store_123",
        order_id: "order_123",
        item_count: 3,
      }),
    ).toEqual({
      store_id: "store_123",
      order_id: "order_123",
      item_count: 3,
    });
  });

  it("emits backend order events with an anonymous identity only when valid", () => {
    const client = createClient();
    const analytics = createServerAnalytics(
      { key: "phc_test-project-key", host: "https://us.i.posthog.com" },
      () => client,
    );
    const properties = {
      store_id: "store_123",
      order_id: "order_123",
      item_count: 2,
    };

    analytics.captureOrderCreated(
      properties,
      "e596a9cb-33bb-4a47-ae37-2b93904c6588",
    );
    analytics.captureOrderCreated(properties, "customer@example.com");

    expect(client.capture).toHaveBeenNthCalledWith(1, {
      distinctId: "e596a9cb-33bb-4a47-ae37-2b93904c6588",
      event: "order_created",
      properties,
    });
    expect(client.capture).toHaveBeenNthCalledWith(2, {
      distinctId: "order_order_123",
      event: "order_created",
      properties,
    });
  });

  it("isolates synchronous, asynchronous capture, initialization, and shutdown failures", async () => {
    const client = createClient();
    client.capture.mockImplementationOnce(() => {
      throw new Error("capture failed");
    });
    client.capture.mockImplementationOnce(() =>
      Promise.reject(new Error("network unavailable")),
    );
    client.shutdown.mockRejectedValue(new Error("network unavailable"));
    const analytics = createServerAnalytics(
      { key: "phc_test-project-key", host: "https://us.i.posthog.com" },
      () => client,
    );

    expect(() =>
      analytics.captureSellerEvent("seller_logged_in", "creator_123", {}),
    ).not.toThrow();
    expect(() =>
      analytics.captureSellerEvent("seller_logged_in", "creator_123", {}),
    ).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
    expect(client.capture).toHaveBeenCalledTimes(2);
    await expect(analytics.shutdown()).resolves.toBeUndefined();
  });

  it("does not capture seller events for invalid creator IDs", () => {
    const client = createClient();
    const analytics = createServerAnalytics(
      { key: "phc_test-project-key", host: "https://us.i.posthog.com" },
      () => client,
    );

    analytics.captureSellerEvent("seller_logged_in", "customer@example.com", {});
    analytics.captureSellerEvent("seller_logged_in", "creator/123", {});

    expect(client.capture).not.toHaveBeenCalled();
  });
});
