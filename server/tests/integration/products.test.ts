import request from "supertest";
import app from "../../src/app.js";
import { randomUUID } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { hashAccessCode } from "../../src/shared/utils/credentials.js";
import { cloudinaryStorage } from "../../src/modules/products/image-storage/cloudinary-storage.js";
import { createProduct } from "../../src/modules/products/products.service.js";
import { serverAnalytics } from "../../src/modules/analytics/posthog.js";
import { resetTestDatabase } from "../helpers/test-database.js";

function createProductRequest(liveId: string, idempotencyKey = randomUUID()) {
  return request(app)
    .post(`/api/v1/lives/${liveId}/products`)
    .set("Idempotency-Key", idempotencyKey);
}

describe("Products API", () => {
  let cookie: string;
  let liveId: string;
  let creatorId: string;

  beforeEach(async () => {
    await resetTestDatabase();

    const accessCode = `LO-${randomUUID()}`;

    const creator = await prisma.creator.create({
      data: {
        name: "Test Creator",
        accessCodeHash: await hashAccessCode(accessCode),
      },
    });
    creatorId = creator.id;

    const loginResponse = await request(app)
      .post("/api/v1/creator/access")
      .send({ accessCode });

    expect(loginResponse.status).toBe(200);

    const setCookie = loginResponse.headers["set-cookie"];
    expect(setCookie).toBeDefined();

    cookie = setCookie[0].split(";")[0];

    const liveResponse = await request(app)
      .post("/api/v1/lives")
      .set("Cookie", cookie)
      .send({ name: "Friday Fashion Live" });

    expect(liveResponse.status).toBe(201);

    liveId = liveResponse.body.data.id;

    expect(
      await prisma.store.findFirst({
        where: { id: liveId, creatorId: creator.id },
      }),
    ).not.toBeNull();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await resetTestDatabase();
  });

  it("rejects multipart product creation so image uploads remain a separate operation", async () => {
    const upload = vi.spyOn(cloudinaryStorage, "upload");
    const response = await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .field("product", JSON.stringify({ name: "Product with photo", price: 2500, stockQuantity: 4 }))
      .attach("image", Buffer.from([0xff, 0xd8, 0xff]), { filename: "shirt.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_PRODUCT_MEDIA_TYPE");
    expect(upload).not.toHaveBeenCalled();
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.productImage.count()).toBe(0);
  });

  it("creates a product without an image and does not call image storage", async () => {
    const upload = vi.spyOn(cloudinaryStorage, "upload");
    const response = await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .set("Idempotency-Key", randomUUID())
      .send({ name: "Product without photo", price: 2500 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ name: "Product without photo", image: null });
    expect(upload).not.toHaveBeenCalled();
    expect(await prisma.product.count()).toBe(1);
    expect(await prisma.productImage.count()).toBe(0);
  });

  it("returns the original product for a matching idempotent retry", async () => {
    const idempotencyKey = randomUUID();
    const first = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "  Classic shirt  ", price: 2500, stockQuantity: 3, options: { Size: ["S", "M"] } });
    const retry = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ options: { Size: ["S", "M"] }, stockQuantity: 3, price: 2500, name: "Classic shirt" });

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.data.id).toBe(first.body.data.id);
    expect(await prisma.product.count()).toBe(1);
    expect(await prisma.productCreationRequest.count()).toBe(1);
  });

  it("emits product events only for newly created or changed products", async () => {
    const capture = vi.spyOn(serverAnalytics, "captureSellerEvent");
    const idempotencyKey = randomUUID();
    const input = { name: "Analytics shirt", price: 2500, stockQuantity: 3 };
    const first = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send(input)
      .expect(201);
    await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send(input)
      .expect(201);
    await request(app)
      .patch(`/api/v1/lives/${liveId}/products/${first.body.data.id}`)
      .set("Cookie", cookie)
      .send({ stockQuantity: 4 })
      .expect(200);
    await request(app)
      .patch(`/api/v1/lives/${liveId}/products/${first.body.data.id}`)
      .set("Cookie", cookie)
      .send({ stockQuantity: 4 })
      .expect(200);
    await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .set("Idempotency-Key", randomUUID())
      .send({ name: "", price: 2500 })
      .expect(400);

    expect(capture.mock.calls).toEqual([
      [
        "product_created",
        creatorId,
        { store_id: liveId, product_id: first.body.data.id },
      ],
      [
        "product_updated",
        creatorId,
        { store_id: liveId, product_id: first.body.data.id },
      ],
    ]);
  });

  it("rejects a matching key with a different normalized payload", async () => {
    const idempotencyKey = randomUUID();
    const first = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Classic shirt", price: 2500 });
    const mismatch = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Classic shirt", price: 3000 });

    expect(first.status).toBe(201);
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(await prisma.product.count()).toBe(1);
  });

  it("returns one product for concurrent requests with the same key", async () => {
    const idempotencyKey = randomUUID();
    const create = () => createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Concurrent shirt", price: 2500, stockQuantity: 2 });
    const results = await Promise.all([create(), create()]);

    expect(results.map((result) => result.status)).toEqual([201, 201]);
    expect(results[0].body.data.id).toBe(results[1].body.data.id);
    expect(await prisma.product.count()).toBe(1);
    expect(await prisma.productCreationRequest.count()).toBe(1);
  });

  it("associates the idempotency key with its creator and Live", async () => {
    const idempotencyKey = randomUUID();
    const first = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Classic shirt", price: 2500 });
    const otherAccessCode = `LO-${randomUUID()}`;
    const otherCreator = await prisma.creator.create({
      data: {
        name: "Other Creator",
        accessCodeHash: await hashAccessCode(otherAccessCode),
      },
    });
    const otherLogin = await request(app)
      .post("/api/v1/creator/access")
      .send({ accessCode: otherAccessCode });
    const otherCookie = otherLogin.headers["set-cookie"][0].split(";")[0];
    const reusedByOtherCreator = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", otherCookie)
      .send({ name: "Classic shirt", price: 2500 });
    const otherLive = await request(app)
      .post("/api/v1/lives")
      .set("Cookie", cookie)
      .send({ name: "Other Live" });
    const reusedInOtherLive = await createProductRequest(otherLive.body.data.id, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Classic shirt", price: 2500 });

    expect(first.status).toBe(201);
    expect(reusedByOtherCreator.status).toBe(409);
    expect(reusedInOtherLive.status).toBe(409);
    expect(reusedInOtherLive.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(await prisma.product.count()).toBe(1);
  });

  it("rejects product creation in another creator's Live", async () => {
    const otherCreator = await prisma.creator.create({
      data: {
        name: "Other Creator",
        accessCodeHash: await hashAccessCode(`LO-${randomUUID()}`),
      },
    });
    const otherLive = await prisma.store.create({
      data: {
        creatorId: otherCreator.id,
        name: "Private Live",
        slug: `private-${randomUUID()}`,
      },
    });
    const response = await createProductRequest(otherLive.id)
      .set("Cookie", cookie)
      .send({ name: "Private product", price: 2500 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("LIVE_NOT_FOUND");
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.productCreationRequest.count()).toBe(0);
  });

  it("returns the committed product when the original response was lost", async () => {
    const idempotencyKey = randomUUID();
    const committed = await createProduct(
      creatorId,
      liveId,
      { name: "Recovered shirt", price: 2500 },
      idempotencyKey,
    );
    const replay = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Recovered shirt", price: 2500 });

    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(committed.id);
    expect(await prisma.product.count()).toBe(1);
  });

  it("rolls back the product when persisting its idempotency record fails", async () => {
    const idempotencyKey = randomUUID();
    await prisma.$executeRaw`CREATE TRIGGER fail_product_creation_request
      BEFORE INSERT ON "ProductCreationRequest"
      BEGIN SELECT RAISE(ABORT, 'simulated idempotency write failure'); END`;

    try {
      const failed = await createProductRequest(liveId, idempotencyKey)
        .set("Cookie", cookie)
        .send({ name: "Atomic shirt", price: 2500 });

      expect(failed.status).toBe(500);
      expect(await prisma.product.count()).toBe(0);
      expect(await prisma.productCreationRequest.count()).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS fail_product_creation_request`;
    }

    const retry = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Atomic shirt", price: 2500 });
    expect(retry.status).toBe(201);
    expect(await prisma.product.count()).toBe(1);
    expect(await prisma.productCreationRequest.count()).toBe(1);
  });

  it("does not recreate a product after its idempotency result was deleted", async () => {
    const idempotencyKey = randomUUID();
    const created = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Deleted shirt", price: 2500 });
    await prisma.product.delete({ where: { id: created.body.data.id } });

    const retry = await createProductRequest(liveId, idempotencyKey)
      .set("Cookie", cookie)
      .send({ name: "Deleted shirt", price: 2500 });

    expect(retry.status).toBe(410);
    expect(retry.body.error.code).toBe("IDEMPOTENCY_RESULT_DELETED");
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.productCreationRequest.count()).toBe(1);
    expect((await prisma.productCreationRequest.findUniqueOrThrow({ where: { idempotencyKey } })).productId).toBeNull();
  });

  it("requires a valid UUID idempotency key", async () => {
    const missing = await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .send({ name: "Classic shirt", price: 2500 });
    const invalid = await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .set("Idempotency-Key", "not-a-uuid")
      .send({ name: "Classic shirt", price: 2500 });

    expect(missing.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(await prisma.product.count()).toBe(0);
  });

  it("creates a product belonging to the creator's Live", async () => {
    const response = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({
        name: "Classic T-shirt",
        price: 10000,
        options: {
          sizes: ["S", "M", "L"],
          colors: ["Black", "White"],
        },
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      liveId,
      name: "Classic T-shirt",
      price: 10000,
      stockQuantity: 0,
      image: null,
      options: {
        sizes: ["S", "M", "L"],
        colors: ["Black", "White"],
      },
    });

    const product = await prisma.product.findUnique({
      where: { id: response.body.data.id },
    });

    expect(product?.storeId).toBe(liveId);
  });

  it("persists a nonzero stock quantity through product creation and listing", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Limited edition bag", price: 10000, stockQuantity: 5 })
      .expect(201);

    expect(created.body.data.stockQuantity).toBe(5);
    const stored = await prisma.product.findUniqueOrThrow({ where: { id: created.body.data.id } });
    expect(stored.stockQuantity).toBe(5);

    const listed = await request(app)
      .get(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .expect(200);
    expect(listed.body.data.find((product: { id: string }) => product.id === created.body.data.id).stockQuantity).toBe(5);
  });

  it("returns optimized Cloudinary image URLs from authenticated product listings", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Product photo", price: 5000 })
      .expect(201);

    await prisma.productImage.create({
      data: {
        productId: created.body.data.id,
        url: "https://res.cloudinary.com/test-cloud/image/upload/v123/test/product.png",
        storageId: "test/product",
        provider: "CLOUDINARY",
      },
    });

    const response = await request(app)
      .get(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .expect(200);

    const imageUrl = new URL(response.body.data[0].image.url);
    expect(imageUrl.origin).toBe("https://res.cloudinary.com");
    expect(imageUrl.pathname).toBe(
      "/test-cloud/image/upload/c_limit,h_900,w_1200/f_auto/q_auto/v123/test/product",
    );
  });

  it("rejects product creation without authentication", async () => {
    const response = await request(app)
      .post(`/api/v1/lives/${liveId}/products`)
      .send({
        name: "Classic T-shirt",
        price: 10000,
      });

    expect(response.status).toBe(401);
  });

  it("rejects a product with an invalid price", async () => {
    const response = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({
        name: "Classic T-shirt",
        price: -100,
      });

    expect(response.status).toBe(400);
  });

  it.each([-1, 1.5, 2_147_483_648])("rejects unsupported stock quantity %s", async (stockQuantity) => {
    const response = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000, stockQuantity });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects empty and duplicate product option groups and choices", async () => {
    const emptyChoice = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000, options: { Size: [""] } });
    const duplicateChoice = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000, options: { Size: ["M", " m "] } });

    expect(emptyChoice.status).toBe(400);
    expect(duplicateChoice.status).toBe(400);
  });

  it("rejects product creation for a nonexistent Live", async () => {
    const response = await createProductRequest(randomUUID())
      .set("Cookie", cookie)
      .send({
        name: "Classic T-shirt",
        price: 10000,
      });

    expect(response.status).toBe(404);
  });

  it("lists products belonging to the creator's Live", async () => {
    await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000 });
    await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Baseball Cap", price: 5000 });

    const response = await request(app)
      .get(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(
      response.body.data.map((product: { name: string }) => product.name),
    ).toEqual(["Classic T-shirt", "Baseball Cap"]);
  });

  it("returns an empty array when a Live has no products", async () => {
    const response = await request(app)
      .get(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it("rejects product listing without authentication", async () => {
    const response = await request(app).get(`/api/v1/lives/${liveId}/products`);

    expect(response.status).toBe(401);
  });

  it("does not list products for another creator's Live", async () => {
    const otherCreator = await prisma.creator.create({
      data: {
        name: "Other Creator",
        accessCodeHash: await hashAccessCode(`LO-${randomUUID()}`),
      },
    });
    const otherLive = await prisma.store.create({
      data: {
        creatorId: otherCreator.id,
        name: "Private Live",
        slug: `private-${randomUUID()}`,
      },
    });

    const response = await request(app)
      .get(`/api/v1/lives/${otherLive.id}/products`)
      .set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("LIVE_NOT_FOUND");
  });

  it("paginates Store products while retaining full-array legacy listing and product detail", async () => {
    const createdProducts = [];
    for (let index = 0; index < 23; index += 1) {
      createdProducts.push(await prisma.product.create({
        data: {
          storeId: liveId,
          name: `Paged product ${String(index).padStart(2, "0")}`,
          price: 1000 + index,
        },
      }));
    }

    const firstPage = await request(app)
      .get(`/api/v1/stores/${liveId}/products`)
      .set("Cookie", cookie)
      .expect(200);
    const secondPage = await request(app)
      .get(`/api/v1/stores/${liveId}/products?page=2&limit=20`)
      .set("Cookie", cookie)
      .expect(200);
    const outOfRange = await request(app)
      .get(`/api/v1/stores/${liveId}/products?page=3&limit=20`)
      .set("Cookie", cookie)
      .expect(200);
    const legacy = await request(app)
      .get(`/api/v1/lives/${liveId}/products`)
      .set("Cookie", cookie)
      .expect(200);
    const detail = await request(app)
      .get(`/api/v1/stores/${liveId}/products/${createdProducts[22]!.id}`)
      .set("Cookie", cookie)
      .expect(200);

    expect(firstPage.body.data).toHaveLength(20);
    expect(secondPage.body.data).toHaveLength(3);
    expect(outOfRange.body.data).toEqual([]);
    expect(outOfRange.body.pagination).toMatchObject({ total: 23, totalPages: 2, hasPreviousPage: true, hasNextPage: false });
    expect(firstPage.body.pagination).toMatchObject({ total: 23, page: 1, limit: 20, totalPages: 2, hasNextPage: true });
    expect(new Set([...firstPage.body.data, ...secondPage.body.data].map((product: { id: string }) => product.id)).size).toBe(23);
    expect(firstPage.body.data[0].storeId).toBe(liveId);
    expect(firstPage.body.data[0].liveId).toBeUndefined();
    expect(legacy.body.data).toHaveLength(23);
    expect(legacy.body.data[0].liveId).toBe(liveId);
    expect(detail.body.data).toMatchObject({ id: createdProducts[22]!.id, storeId: liveId });
  });

  it("rejects invalid Store product pagination parameters", async () => {
    const response = await request(app)
      .get(`/api/v1/stores/${liveId}/products?page=1.5&limit=101`)
      .set("Cookie", cookie)
      .expect(400);
    expect(response.body.error).toBeDefined();
  });

  it("updates product fields and allows clearing options", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({
        name: "Classic T-shirt",
        price: 10000,
        options: { sizes: ["S", "M", "L"] },
        stockQuantity: 5,
      });

    const response = await request(app)
      .patch(`/api/v1/lives/${liveId}/products/${created.body.data.id}`)
      .set("Cookie", cookie)
      .send({ name: "Cotton T-shirt", price: 12500, options: null, stockQuantity: 0 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: created.body.data.id,
      liveId,
      name: "Cotton T-shirt",
      price: 12500,
      options: null,
      stockQuantity: 0,
    });
  });

  it("rejects an empty product update", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000 });

    const response = await request(app)
      .patch(`/api/v1/lives/${liveId}/products/${created.body.data.id}`)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("does not update a product from another creator's Live", async () => {
    const otherCreator = await prisma.creator.create({
      data: {
        name: "Other Creator",
        accessCodeHash: await hashAccessCode(`LO-${randomUUID()}`),
      },
    });
    const otherLive = await prisma.store.create({
      data: {
        creatorId: otherCreator.id,
        name: "Private Live",
        slug: `private-${randomUUID()}`,
      },
    });
    const product = await prisma.product.create({
      data: { storeId: otherLive.id, name: "Private product", price: 5000 },
    });

    const response = await request(app)
      .patch(`/api/v1/lives/${otherLive.id}/products/${product.id}`)
      .set("Cookie", cookie)
      .send({ name: "Changed name" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PRODUCT_NOT_FOUND");
  });

  it("deletes a product without order history", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000 });

    const response = await request(app)
      .delete(`/api/v1/lives/${liveId}/products/${created.body.data.id}`)
      .set("Cookie", cookie);

    expect(response.status).toBe(204);
    expect(
      await prisma.product.findUnique({ where: { id: created.body.data.id } }),
    ).toBeNull();
  });

  it("prevents deleting a product referenced by order history", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000 });
    await prisma.order.create({
      data: {
        storeId: liveId,
        customerName: "Ama Mensah",
        customerPhone: "0241234567",
        deliveryLocation: "Accra",
        totalAmount: 10000,
        items: {
          create: {
            productId: created.body.data.id,
            productName: "Classic T-shirt",
            unitPrice: 10000,
            quantity: 1,
          },
        },
      },
    });

    const response = await request(app)
      .delete(`/api/v1/lives/${liveId}/products/${created.body.data.id}`)
      .set("Cookie", cookie);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PRODUCT_IN_USE");
    expect(
      await prisma.product.findUnique({ where: { id: created.body.data.id } }),
    ).not.toBeNull();
  });

  it("does not delete a product from another creator's Live", async () => {
    const otherCreator = await prisma.creator.create({
      data: {
        name: "Other Creator",
        accessCodeHash: await hashAccessCode(`LO-${randomUUID()}`),
      },
    });
    const otherLive = await prisma.store.create({
      data: {
        creatorId: otherCreator.id,
        name: "Private Live",
        slug: `private-${randomUUID()}`,
      },
    });
    const product = await prisma.product.create({
      data: { storeId: otherLive.id, name: "Private product", price: 5000 },
    });

    const response = await request(app)
      .delete(`/api/v1/lives/${otherLive.id}/products/${product.id}`)
      .set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PRODUCT_NOT_FOUND");
    expect(
      await prisma.product.findUnique({ where: { id: product.id } }),
    ).not.toBeNull();
  });

  it("requires authentication to update and delete products", async () => {
    const created = await createProductRequest(liveId)
      .set("Cookie", cookie)
      .send({ name: "Classic T-shirt", price: 10000 });

    const update = await request(app)
      .patch(`/api/v1/lives/${liveId}/products/${created.body.data.id}`)
      .send({ name: "Changed name" });
    const deletion = await request(app).delete(
      `/api/v1/lives/${liveId}/products/${created.body.data.id}`,
    );

    expect(update.status).toBe(401);
    expect(deletion.status).toBe(401);
  });
});
