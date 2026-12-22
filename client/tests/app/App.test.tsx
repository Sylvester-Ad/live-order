import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppProviders } from "../../src/app/providers";
import { createTestRouter } from "../../src/app/router";

function renderRoute(path: string) {
  return render(
    <AppProviders>
      <RouterProvider router={createTestRouter([path])} />
    </AppProviders>,
  );
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("application routes", () => {
  it("shows the public landing page without checking seller authentication", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/");

    expect(
      screen.getByRole("heading", {
        name: "Turn social media interest into organised orders.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Create your online Store, share your products wherever your customers find you/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Customers can browse and order without creating an account/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Selling moves fast. Details get left behind.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /One tote product shared separately/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Different customer chats contain/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Your link travels. Orders land here.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Customers browse your Store and order there\. Messages do not sync\./))
      .toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "A Store customers can browse" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /create your online store/i }),
    ).toHaveAttribute("href", "/register");
    expect(
      screen.getByRole("link", { name: "Privacy Policy" }),
    ).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "support@liveorder.site" }))
      .toHaveAttribute("href", "mailto:support@liveorder.site");
    expect(screen.getByRole("link", { name: /Chat with Sylvester · 050 962 3357/ }))
      .toHaveAttribute("href", "https://wa.me/233509623357");
    expect(screen.getByRole("link", { name: /Chat with Rose · 053 280 2277/ }))
      .toHaveAttribute("href", "https://wa.me/233532802277");
    for (const link of [
      screen.getByRole("link", { name: /Chat with Sylvester/ }),
      screen.getByRole("link", { name: /Chat with Rose/ }),
    ]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(
      screen.getAllByRole("link", { name: /sign in/i })[0],
    ).toHaveAttribute("href", "/login");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps registration feedback conditional for generic email responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      data: {
        message: "If the details can be used, LiveOrder will email next steps.",
      },
    }, 202)));

    renderRoute("/register");
    expect(
      await screen.findByRole("link", { name: "Read our Privacy Policy" }),
    ).toHaveAttribute("href", "/privacy");
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ama" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ama@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "SellerPassword123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Request received.")).toBeInTheDocument();
    expect(screen.queryByText(/Check your email for a verification link/i)).not.toBeInTheDocument();
    expect(screen.getByText(/If the details can be used, LiveOrder will email next steps/i)).toBeInTheDocument();
  });

  it("shows the privacy policy on a public route without checking seller authentication", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/privacy");

    expect(screen.getByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Information we collect" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Data retention" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "support@liveorder.site" }))
      .toHaveAttribute("href", "mailto:support@liveorder.site");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the terms of service on a public route without checking seller authentication", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/terms");

    expect(screen.getByRole("heading", { name: "Terms of Service" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Seller responsibilities" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Customer responsibilities" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Orders and payment" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Account access and misuse" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Changes to these terms" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fees" })).toBeInTheDocument();
    expect(screen.getByText(/Submitting an order does not guarantee that the seller will accept or fulfil it/))
      .toBeInTheDocument();
    expect(screen.getByText(/LiveOrder may restrict, suspend, or terminate access in response to serious misuse/))
      .toBeInTheDocument();
    expect(screen.getByRole("link", { name: "support@liveorder.site" }))
      .toHaveAttribute("href", "mailto:support@liveorder.site");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated sellers to login", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            {
              error: {
                code: "UNAUTHENTICATED",
                message: "Authentication required",
              },
            },
            401,
          ),
        ),
    );

    renderRoute("/dashboard");

    expect(
      await screen.findByRole("heading", { name: /sign in to liveorder/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /seller navigation/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps the public storefront outside seller authentication", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        data: {
          id: "live-1",
          name: "Friday Fashion Live",
          slug: "friday-fashion",
          status: "PUBLISHED",
          tiktokLiveUrl: null,
          products: [
            {
              id: "product-1",
              name: "Cotton Shirt",
              price: 12550,
              options: null,
            },
          ],
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/live/friday-fashion");

    expect(
      await screen.findByRole("heading", { name: "Friday Fashion Live" }),
    ).toBeInTheDocument();
    expect(screen.getByText("GH₵ 125.50")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/api/v1/public/stores/friday-fashion",
    );
  });

  it("signs in with email and password, then shows the seller's Stores", async () => {
    const live = {
      id: "live-1",
      name: "Friday Fashion Live",
      slug: "friday-fashion",
      status: "PUBLISHED",
      tiktokLiveUrl: null,
      createdAt: "2026-10-12T10:00:00.000Z",
      updatedAt: "2026-10-12T10:00:00.000Z",
    };
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.includes("/creator/me")) {
          return jsonResponse(
            {
              error: {
                code: "UNAUTHENTICATED",
                message: "Authentication required",
              },
            },
            401,
          );
        }
        if (url.includes("/creator/password/login")) {
          expect(JSON.parse(String(init?.body))).toEqual({
            email: "ama@example.com",
            password: "SellerPassword123",
          });
          return jsonResponse({ data: { id: "creator-1", name: "Ama" } });
        }
        if (url.includes("/stores")) {
          return jsonResponse({ data: [live] });
        }

        throw new Error(`Unexpected request: ${url}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/login");

    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "ama@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "SellerPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { name: "Welcome back, Ama" }),
    ).toBeInTheDocument();
    await screen.findByRole("region", { name: "Store summary" });
    expect(
      screen.getByRole("link", { name: "Open Friday Fashion Live workspace" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  });

  it("keeps account claiming visible for sellers who still use an access code", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            {
              error: {
                code: "UNAUTHENTICATED",
                message: "Authentication required",
              },
            },
            401,
          ),
        ),
    );
    renderRoute("/login");

    expect(
      await screen.findByRole("heading", { name: /sign in to liveorder/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /claim your existing account/i }),
    ).toHaveAttribute("href", "/claim-account");
  });

  it("shows a useful not-found screen for unknown routes", async () => {
    renderRoute("/does-not-exist");

    expect(
      screen.getByRole("heading", { name: /couldn't find that page/i }),
    ).toBeInTheDocument();
  });
});
