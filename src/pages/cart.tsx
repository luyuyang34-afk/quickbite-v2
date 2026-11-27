import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/feedback";
import {
  queryKeys,
  useCart,
  useCheckout,
  useUpdateCartItem,
} from "@/lib/queries";
import { ApiError } from "@/lib/api-error";
import { useSession } from "@/lib/session";
import { errorMessage, money } from "@/lib/presentation";
import type { Cart, Order } from "@/lib/types";

function QuantityControls({
  menuItemId,
  name,
  quantity,
  stock,
}: {
  menuItemId: number;
  name: string;
  quantity: number;
  stock?: number;
}) {
  const update = useUpdateCartItem();
  const change = (next: number) =>
    update.mutate(
      { menuItemId, quantity: next },
      { onError: (error) => toast.error(errorMessage(error)) },
    );
  const atLimit = stock !== undefined && quantity >= stock;
  return (
    <div className="quantity-controls" aria-busy={update.isPending}>
      <Button
        size="icon-sm"
        variant="outline"
        aria-label={`Remove one ${name}`}
        disabled={update.isPending}
        onClick={() => change(quantity - 1)}
      >
        {quantity === 1 ? <Trash2 size={15} /> : <Minus size={15} />}
      </Button>
      <span aria-label={`Quantity ${quantity}`}>{quantity}</span>
      <Button
        size="icon-sm"
        variant="outline"
        aria-label={`Add one more ${name}`}
        title={atLimit ? `Only ${stock} left` : undefined}
        disabled={update.isPending || atLimit}
        onClick={() => change(quantity + 1)}
      >
        <Plus size={15} />
      </Button>
    </div>
  );
}

function CartLines({
  cart,
  editable = false,
}: {
  cart: Cart;
  editable?: boolean;
}) {
  return (
    <ul className={editable ? "cart-lines" : "cart-lines compact"}>
      {cart.order_items.map((item, index) => {
        const quantity = item.quantity ?? 1;
        return (
          <li key={item.order_item_id ?? `${item.menu_item_name}-${index}`}>
            {editable && item.menu_item_id !== undefined ? (
              <QuantityControls
                menuItemId={item.menu_item_id}
                name={item.menu_item_name}
                quantity={quantity}
                stock={item.stock}
              />
            ) : (
              <span
                className="cart-item-quantity"
                aria-label={`Quantity ${quantity}`}
              >
                {quantity}
              </span>
            )}
            <div>
              <h3>{item.menu_item_name}</h3>
              {editable && item.stock !== undefined && item.stock < quantity && (
                <p className="stock-warning">
                  {item.stock === 0 ? "Sold out" : `Only ${item.stock} left`}
                </p>
              )}
            </div>
            <strong>{money(item.price * quantity)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function OrderLines({ order }: { order: Order }) {
  return (
    <ul className="cart-lines compact">
      {order.lines.map((line, index) => (
        <li key={`${line.menu_item_id ?? line.menu_item_name}-${index}`}>
          <span className="cart-item-quantity" aria-label={`Quantity ${line.quantity}`}>
            {line.quantity}
          </span>
          <div>
            <h3>{line.menu_item_name}</h3>
          </div>
          <strong>{money(line.price * line.quantity)}</strong>
        </li>
      ))}
    </ul>
  );
}

export { OrderLines };

/** A stable fingerprint of the cart; a new checkout attempt (new key) starts when it changes. */
function cartSignature(cart?: Cart): string {
  return (cart?.order_items ?? [])
    .map((item) => `${item.menu_item_id}:${item.quantity ?? 1}`)
    .join(",");
}

export function CartPage({ checkout = false }: { checkout?: boolean }) {
  const session = useSession();
  const cart = useCart(session.isAuthenticated && !session.isSigningOut);
  const order = useCheckout();
  const client = useQueryClient();
  const navigate = useNavigate();
  const submitting = useRef(false);
  // One idempotency key per checkout attempt. Retrying after a timeout or 5xx reuses it, so the
  // server returns the original order instead of placing a second one.
  const idempotencyKey = useRef<string | null>(null);
  const signature = cartSignature(cart.data);
  useEffect(() => {
    idempotencyKey.current = null;
  }, [signature]);
  const [submitError, setSubmitError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  async function placeOrder() {
    if (
      !cart.data?.order_items.length ||
      submitting.current ||
      session.isSigningOut
    )
      return;
    const requestSessionId = session.sessionId;
    const isCurrentSession = () =>
      client.getQueryData<{ sessionId: string }>(queryKeys.session)
        ?.sessionId === requestSessionId;
    submitting.current = true;
    setSubmitError("");
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const placed = await order.mutateAsync(idempotencyKey.current);
      if (!isCurrentSession()) return;
      idempotencyKey.current = null;
      navigate("/order-confirmation", {
        replace: true,
        state: { order: placed, sessionId: requestSessionId },
      });
    } catch (error) {
      if (!isCurrentSession()) return;
      const outcomeUnknown =
        !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
      // 4xx: the server rejected this attempt, so the next one gets a fresh key.
      if (!outcomeUnknown) idempotencyKey.current = null;
      setCanRetry(outcomeUnknown);
      setSubmitError(errorMessage(error));
    } finally {
      submitting.current = false;
    }
  }
  if (cart.isLoading)
    return (
      <div
        className="page-content"
        role="status"
        aria-label="Loading your cart"
      >
        <Skeleton className="mb-5 h-12 w-60" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  if (cart.isError)
    return (
      <div className="page-content">
        <ErrorState
          error={cart.error}
          retry={() => {
            void cart.refetch();
          }}
        />
      </div>
    );
  if (!cart.data?.order_items.length)
    return (
      <div className="page-content">
        <div className="page-intro">
          <div>
            <h1>{checkout ? "Checkout" : "Your cart"}</h1>
          </div>
        </div>
        <EmptyState
          cart
          title="Your cart is empty"
          description="Browse a restaurant menu and add items to get started."
          action={
            <Button asChild size="lg">
              <Link to="/">
                Browse restaurants <ArrowRight size={17} />
              </Link>
            </Button>
          }
        />
      </div>
    );
  const data = cart.data;
  const count = data.order_items.reduce(
    (sum, item) => sum + (item.quantity ?? 1),
    0,
  );
  return (
    <div className="page-content cart-page">
      <Link to={checkout ? "/cart" : "/"} className="back-link">
        <ArrowLeft size={16} />
        {checkout ? "Back to your cart" : "Browse restaurants"}
      </Link>
      <div className="page-intro">
        <div>
          <h1>{checkout ? "Checkout" : "Your cart"}</h1>
          {checkout && <p>Review your items before placing the order.</p>}
        </div>
      </div>
      <div className="checkout-layout">
        <section className="cart-panel">
          <div className="cart-panel-heading">
            <h2>{checkout ? "Order details" : "Items"}</h2>
            <span>
              {count} {count === 1 ? "item" : "items"}
            </span>
          </div>
          <CartLines cart={data} editable={!checkout} />
          {!checkout && (
            <p className="cart-support-note">
              Stock is confirmed when you place the order.
            </p>
          )}
        </section>
        <aside className="order-summary">
          <h2>Order summary</h2>
          <div className="summary-total">
            <span>Total</span>
            <strong>{money(data.total_price)}</strong>
          </div>
          <p className="summary-caption">Total provided by the restaurant.</p>
          {submitError && (
            <div role="alert" className="form-error">
              <p>{submitError}</p>
              {canRetry ? (
                <p className="mt-2">
                  Trying again is safe: you will not be charged twice.
                </p>
              ) : (
                <p className="mt-2">
                  <Link to="/cart" className="underline">
                    Review your cart
                  </Link>{" "}
                  and try again.
                </p>
              )}
            </div>
          )}
          {checkout ? (
            <Button
              size="lg"
              className="w-full"
              disabled={
                order.isPending || cart.isFetching || session.isSigningOut
              }
              onClick={() => {
                void placeOrder();
              }}
            >
              {order.isPending && (
                <LoaderCircle className="animate-spin" size={17} />
              )}{" "}
              {order.isPending
                ? "Placing your order…"
                : canRetry
                  ? "Try again"
                  : "Place order"}
            </Button>
          ) : (
            <Button asChild size="lg" className="w-full">
              <Link to="/checkout">
                Checkout <ArrowRight size={17} />
              </Link>
            </Button>
          )}
          {checkout && (
            <p className="checkout-disclosure">
              QuickBite submits your order. No payment details are collected
              here.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
export function ConfirmationPage() {
  const location = useLocation();
  const session = useSession();
  const state = location.state as {
    order?: Order;
    sessionId?: string;
  } | null;
  if (
    !state?.order ||
    !session.sessionId ||
    state.sessionId !== session.sessionId
  )
    return (
      <div className="page-content">
        <EmptyState
          title="Order confirmation unavailable"
          description="Your past orders are on the Orders page."
          action={
            <Button asChild>
              <Link to="/orders">View your orders</Link>
            </Button>
          }
        />
      </div>
    );
  const placed = state.order;
  return (
    <div className="page-content confirmation-page">
      <div className="confirmation-mark">
        <Check size={24} />
      </div>
      <h1>Order confirmed!</h1>
      <p>Order #{placed.id} has been placed.</p>
      <section className="receipt">
        <div className="cart-panel-heading">
          <h2>Order details</h2>
        </div>
        <OrderLines order={placed} />
        <div className="summary-total">
          <span>Order total</span>
          <strong>{money(placed.total_price)}</strong>
        </div>
        <p className="receipt-note">
          {new Date(placed.created_at).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      </section>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg" variant="outline">
          <Link to="/orders">View your orders</Link>
        </Button>
        <Button asChild size="lg">
          <Link to="/">
            Browse restaurants <ArrowRight size={17} />
          </Link>
        </Button>
      </div>
    </div>
  );
}
