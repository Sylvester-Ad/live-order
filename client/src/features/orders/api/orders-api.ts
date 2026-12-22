import type { components } from "../../../types/openapi.generated";
import { api } from "../../../lib/api-client";
import { analytics } from "../../../lib/analytics";

export type CreateCustomerOrderInput = components["schemas"]["CreateOrderRequest"];
export type CreatedCustomerOrder = components["schemas"]["StoreOrderResponse"];

export const customerOrdersApi = {
  create(storeId: string, input: CreateCustomerOrderInput, idempotencyKey: string) {
    const visitorId = analytics.getAnonymousDistinctId();
    return api.post<CreatedCustomerOrder>(
      `/v1/stores/${encodeURIComponent(storeId)}/orders`,
      input,
      {
        headers: {
          "Idempotency-Key": idempotencyKey,
          ...(visitorId && { "X-Analytics-Visitor-Id": visitorId }),
        },
      },
    );
  },
};
