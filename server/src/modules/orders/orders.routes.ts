import { Router } from "express";
import { requireCreator } from "../../shared/middleware/require-creator.js";
import {
  createOrderSchema,
  orderIdempotencyKeySchema,
  orderResponseSchema,
  paginatedOrderListSchema,
  updateOrderSchema,
} from "./orders.schemas.js";
import {
  createOrder,
  listOrders,
  markOrderAsPaid,
  exportOrders,
} from "./orders.service.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toCsv } from "../../shared/utils/csv.js";
import { normalizedPagination, paginationQuerySchema } from "../../shared/utils/pagination.js";

const router = Router();

router.post("/lives/:liveId/orders", async (req, res, next) => {
  try {
    const input = createOrderSchema.parse(req.body);
    const rawIdempotencyKey = req.get("Idempotency-Key");
    const idempotencyKey = rawIdempotencyKey === undefined
      ? undefined
      : orderIdempotencyKeySchema.parse(rawIdempotencyKey);
    const liveId = req.params.liveId;

    if (typeof liveId !== "string") {
      return res.status(400).json({
        error: {
          code: "INVALID_LIVE_ID",
          message: "Live ID must be a single string",
        },
      });
    }

    const order = await createOrder(
      liveId,
      input,
      idempotencyKey,
      req.get("X-Analytics-Visitor-Id"),
    );

    return res.status(201).json({
      data: orderResponseSchema.parse({ ...order, liveId: order.storeId }),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/lives/:liveId/orders", requireCreator, async (req, res, next) => {
  try {
    const liveId = req.params.liveId;

    if (typeof liveId !== "string") {
      throw new AppError(
        400,
        "INVALID_LIVE_ID",
        "Live ID must be a single string",
      );
    }

    const query = paginationQuerySchema.parse(req.query);
    const storeApiRequest = req.originalUrl.split("?")[0]?.startsWith("/api/v1/stores/") ?? false;
    const shouldPaginate = storeApiRequest || query.page !== undefined || query.limit !== undefined;
    const result = await listOrders(
      req.creator!.id,
      liveId,
      shouldPaginate ? normalizedPagination(query) : undefined,
    );

    if (Array.isArray(result)) {
      return res.json({ data: result.map((order) => orderResponseSchema.parse({ ...order, liveId: order.storeId })) });
    }

    return res.json(paginatedOrderListSchema.parse({
      data: result.data.map((order) => ({ ...order, liveId: order.storeId })),
      pagination: result.pagination,
    }));
  } catch (error) {
    next(error);
  }
});

router.patch("/orders/:orderId", requireCreator, async (req, res, next) => {
  try {
    const orderId = req.params.orderId;

    if (typeof orderId !== "string") {
      throw new AppError(
        400,
        "INVALID_ORDER_ID",
        "Order ID must be a single string",
      );
    }

    const input = updateOrderSchema.parse(req.body);

    const order = await markOrderAsPaid(req.creator!.id, orderId);

    return res.json({
      data: orderResponseSchema.parse({
        ...order,
        liveId: order.storeId,
        paymentStatus: input.paymentStatus,
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/lives/:liveId/orders/export",
  requireCreator,
  async (req, res, next) => {
    try {
      const liveId = req.params.liveId;

      if (typeof liveId !== "string") {
        throw new AppError(
          400,
          "INVALID_LIVE_ID",
          "Live ID must be a single string",
        );
      }

      const { live, orders } = await exportOrders(
        req.creator!.id,
        liveId,
      );

      const headers = [
        "Order ID",
        "Order Date",
        "Customer Name",
        "Customer Phone",
        "Delivery Location",
        "Payment Status",
        "Order Total (Pesewas)",
        "Product ID",
        "Product Name",
        "Unit Price (Pesewas)",
        "Quantity",
        "Item Total (Pesewas)",
        "Selected Options",
      ];

      const rows = orders.flatMap((order) =>
        order.items.map((item) => [
          order.id,
          order.createdAt.toISOString(),
          order.customerName,
          order.customerPhone,
          order.deliveryLocation,
          order.paymentStatus,
          order.totalAmount,
          item.productId,
          item.productName,
          item.unitPrice,
          item.quantity,
          item.unitPrice * item.quantity,
          item.selectedOptions == null
            ? ""
            : JSON.stringify(item.selectedOptions),
          order.reference ?? "",
        ]),
      );

      headers.push("Order Reference");

      const csv = toCsv(headers, rows);

      const safeLiveName = live.name
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "live";

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeLiveName}-orders.csv"`,
      );
      res.setHeader("Cache-Control", "no-store");

      return res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
