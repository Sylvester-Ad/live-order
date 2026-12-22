import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { EmptyState, LoadingState, Notice, RequestFailure } from "../../../components/feedback/feedback";
import { PageHeader } from "../../../components/layout/page-header";
import { Button } from "../../../components/ui/button";
import { Card, CardContent } from "../../../components/ui/card";
import { StatusBadge } from "../../../components/ui/status-badge";
import { buttonClassName } from "../../../components/ui/button-styles";
import { analytics } from "../../../lib/analytics";
import { formatPesewas } from "../../../lib/format-money";
import { useCurrentCreator } from "../../auth/hooks/use-auth";
import { useStores } from "../../lives/hooks/use-lives";
import { useExportOrdersCsv, useMarkOrderPaid, useSellerOrder, useSellerOrders } from "../hooks/use-seller-orders";
import { OrderDetails } from "../components/order-details";
import { OrderProductThumbnail } from "../components/order-product-thumbnail";
import { OrderPaymentAction } from "../components/order-payment-action";

function formatOrderDate(value: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function safeFilenamePart(value: string) {
  return value.trim().replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "live";
}

export function OrdersPage() {
  const { storeId = "", orderId } = useParams();
  return <OrdersPageForStore key={storeId} storeId={storeId} orderId={orderId} />;
}

function OrdersPageForStore({ storeId, orderId }: { storeId: string; orderId?: string }) {
  const stores = useStores({ refetchOnMount: "always" });
  const creator = useCurrentCreator();
  const pageSize = 20;
  const [page, setPage] = useState(1);
  const orders = useSellerOrders(storeId, page, pageSize, !orderId);
  const orderDetail = useSellerOrder(storeId, orderId);
  const markPaid = useMarkOrderPaid(storeId);
  const exportOrders = useExportOrdersCsv();
  const [paidNotice, setPaidNotice] = useState(false);
  const [exportError, setExportError] = useState(false);
  const viewedOrderContext = useRef<string | null>(null);
  const orderViewReady = orderId ? Boolean(orderDetail.data) : Boolean(orders.data);

  useEffect(() => {
    if (!creator.data?.id || !orderViewReady) return;
    const viewContext = orderId ? `order:${orderId}` : "list";
    if (viewedOrderContext.current === viewContext) return;
    viewedOrderContext.current = viewContext;
    analytics.captureSellerOrderViewed(creator.data.id, storeId);
  }, [creator.data?.id, orderId, orderViewReady, storeId]);

  if (stores.isPending) return <LoadingState label="Loading Store details…" />;
  if (stores.isError && !stores.data) return <RequestFailure label="We couldn't load the selected Store." onRetry={() => void stores.refetch()} />;
  if (!stores.data) return <LoadingState label="Loading Store details…" />;
  const store = stores.data.find((item) => item.id === storeId);
  if (!store) return <EmptyState description="This Store may have been removed or may not belong to your account." title="Store not found" action={<Link className={buttonClassName("secondary")} to="/stores">All Stores</Link>} />;
  const selectedStore = store;

  if (!orderId && orders.isPending) return <LoadingState label="Loading orders…" />;
  if (!orderId && orders.isError && !orders.data) return <RequestFailure label="We couldn't load orders for this Store." onRetry={() => void orders.refetch()} />;
  const orderPage = orders.data;
  const orderList = orderPage?.data ?? [];
  const selectedOrder = orderDetail.data;

  function download(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeFilenamePart(selectedStore.name)}-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function handleExport() {
    setExportError(false);
    try {
      const blob = await exportOrders.mutateAsync(storeId);
      download(blob);
    } catch {
      setExportError(true);
    }
  }

  if (orderId) {
    if (orderDetail.isPending) return <LoadingState label="Loading order details…" />;
    if (orderDetail.isError) return <RequestFailure label="We couldn't load this order for the selected Store." onRetry={() => void orderDetail.refetch()} />;
    if (!selectedOrder) {
      return <EmptyState title="Order not found" description="This order is not part of the selected Store, or it is no longer available." action={<Link className={buttonClassName("secondary")} to={`/stores/${storeId}/orders`}>Back to orders</Link>} />;
    }
    return (
      <>
        {orders.isError && <div className="mb-4"><RequestFailure label="Orders could not be refreshed. Showing the last confirmed information." onRetry={() => void orders.refetch()} /></div>}
        {paidNotice && <div className="mb-4"><Notice title="Order marked as paid." tone="success" /></div>}
        <OrderDetails
          store={selectedStore}
          order={selectedOrder}
          onBack={`/stores/${storeId}/orders`}
          paymentAction={selectedOrder.paymentStatus === "PENDING" ? <OrderPaymentAction orderId={selectedOrder.id} onMarkPaid={(id) => markPaid.mutateAsync(id)} onSuccess={() => setPaidNotice(true)} pending={markPaid.isPending} /> : undefined}
        />
      </>
    );
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-3">
        <Link className={buttonClassName("ghost", "sm")} to={`/stores/${storeId}`}>← Store management</Link>
        <Link className={buttonClassName("ghost", "sm")} to="/dashboard">Dashboard</Link>
      </div>
      <PageHeader
        description={`Orders placed for ${selectedStore.name}. Payment is confirmed manually by you.`}
        eyebrow="Store workspace"
        title="Orders"
        action={<Button disabled={exportOrders.isPending} onClick={() => void handleExport()} type="button" variant="secondary">{exportOrders.isPending ? "Preparing export…" : "Export CSV"}</Button>}
      />
      {exportError && <div className="mb-4"><Notice title="The order export could not be downloaded. Please try again." /></div>}
      {orders.isError && <div className="mb-4"><RequestFailure label="Orders could not be refreshed. Showing the last confirmed information." onRetry={() => void orders.refetch()} /></div>}
      {paidNotice && <div className="mb-4"><Notice title="Order marked as paid." tone="success" /></div>}

      <div aria-live="polite" className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
        <span>{orderPage?.pagination.total ?? 0} {orderPage?.pagination.total === 1 ? "order" : "orders"} total</span>
        <span>Page {page} of {Math.max(orderPage?.pagination.totalPages ?? 0, 1)}</span>
      </div>

      {orderList.length === 0 ? (
        <EmptyState title={orderPage && orderPage.pagination.total > 0 ? "No orders on this page" : "No orders yet"} description={orderPage && orderPage.pagination.total > 0 ? "Go to the previous page to see this Store's orders." : "Customer orders for this Store will appear here."} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-panel border border-border bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wide text-ink-muted"><tr>
                  <th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Items</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr></thead>
                <tbody className="divide-y divide-border">{orderList.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-4 font-mono font-semibold text-ink">{order.reference}</td>
                    <td className="px-4 py-4 text-ink">{order.customerName}</td>
                    <td className="px-4 py-4 text-ink-muted">{formatOrderDate(order.createdAt)}</td>
                    <td className="px-4 py-4 text-ink-muted">
                      <div aria-label={`${order.reference} ordered products`} className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {order.items.slice(0, 3).map((item) => (
                            <OrderProductThumbnail imageUrl={item.productImageUrl} key={item.id} productName={item.productName} />
                          ))}
                        </div>
                        <span>{order.items.length} {order.items.length === 1 ? "line" : "lines"}{order.items.length > 3 ? ` · +${order.items.length - 3} more` : ""}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 font-semibold tabular-nums text-ink">{formatPesewas(order.totalAmount)}</td>
                    <td className="px-4 py-4"><StatusBadge tone={order.paymentStatus === "PAID" ? "paid" : "pending"}>{order.paymentStatus === "PAID" ? "Paid" : "Unpaid"}</StatusBadge></td>
                    <td className="px-4 py-4"><div className="flex justify-end gap-2"><Link className={buttonClassName("secondary", "sm")} to={`/stores/${storeId}/orders/${order.id}`}>View order</Link>{order.paymentStatus === "PENDING" && <OrderPaymentAction orderId={order.id} onMarkPaid={(id) => markPaid.mutateAsync(id)} onSuccess={() => setPaidNotice(true)} pending={markPaid.isPending} />}</div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
          <ul className="grid gap-3 md:hidden">{orderList.map((order) => (
            <li key={order.id}>
              <Card><CardContent className="grid gap-3">
                <div className="flex items-start justify-between gap-3"><div><p className="font-mono font-bold text-ink">{order.reference}</p><p className="text-sm text-ink-muted">{order.customerName}</p></div><StatusBadge tone={order.paymentStatus === "PAID" ? "paid" : "pending"}>{order.paymentStatus === "PAID" ? "Paid" : "Unpaid"}</StatusBadge></div>
                <div aria-label={`${order.reference} ordered products`} className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {order.items.slice(0, 3).map((item) => (
                      <OrderProductThumbnail imageUrl={item.productImageUrl} key={item.id} productName={item.productName} />
                    ))}
                  </div>
                  <span className="text-sm text-ink-muted">{order.items.length} {order.items.length === 1 ? "line" : "lines"}{order.items.length > 3 ? ` · +${order.items.length - 3} more` : ""}</span>
                </div>
                <div className="flex justify-between gap-3 text-sm"><span className="text-ink-muted">{formatOrderDate(order.createdAt)} · {order.items.length} {order.items.length === 1 ? "line" : "lines"}</span><span className="font-bold tabular-nums text-ink">{formatPesewas(order.totalAmount)}</span></div>
                <div className="flex flex-wrap gap-2"><Link className={buttonClassName("secondary", "sm")} to={`/stores/${storeId}/orders/${order.id}`}>View order</Link>{order.paymentStatus === "PENDING" && <OrderPaymentAction orderId={order.id} onMarkPaid={(id) => markPaid.mutateAsync(id)} onSuccess={() => setPaidNotice(true)} pending={markPaid.isPending} />}</div>
              </CardContent></Card>
            </li>
          ))}</ul>
        </>
      )}

      <nav aria-label="Order pages" className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4">
        <Button disabled={page <= 1 || orders.isFetching} onClick={() => setPage((currentPage) => currentPage - 1)} type="button" variant="secondary">Previous</Button>
        <span className="text-sm text-ink-muted">Page {page} of {Math.max(orderPage?.pagination.totalPages ?? 0, 1)}</span>
        <Button disabled={!orderPage?.pagination.hasNextPage || orders.isFetching} onClick={() => setPage((currentPage) => currentPage + 1)} type="button" variant="secondary">Next</Button>
      </nav>
    </>
  );
}
