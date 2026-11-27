import { ArrowRight, ReceiptText } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/feedback";
import { useOrders } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { money } from "@/lib/presentation";
import { OrderLines } from "@/pages/cart";

export function OrdersPage() {
  const session = useSession();
  const orders = useOrders(session.isAuthenticated && !session.isSigningOut);
  if (orders.isLoading)
    return (
      <div className="page-content" role="status" aria-label="Loading your orders">
        <Skeleton className="mb-5 h-12 w-60" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    );
  if (orders.isError)
    return (
      <div className="page-content">
        <ErrorState error={orders.error} retry={() => void orders.refetch()} />
      </div>
    );
  return (
    <div className="page-content orders-page">
      <div className="page-intro">
        <div>
          <h1>Your orders</h1>
          <p>Your 20 most recent orders.</p>
        </div>
      </div>
      {!orders.data?.length ? (
        <EmptyState
          title="No orders yet"
          description="Orders you place will show up here."
          action={
            <Button asChild size="lg">
              <Link to="/">
                Browse restaurants <ArrowRight size={17} />
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="order-list">
          {orders.data.map((order) => (
            <section className="receipt" key={order.id}>
              <div className="cart-panel-heading">
                <h2>
                  <ReceiptText size={18} aria-hidden="true" /> Order #{order.id}
                </h2>
                <span>
                  {new Date(order.created_at).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              <OrderLines order={order} />
              <div className="summary-total">
                <span>Total</span>
                <strong>{money(order.total_price)}</strong>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
