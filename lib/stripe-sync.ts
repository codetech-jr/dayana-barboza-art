import { stripe } from '@/lib/stripe';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * STRIPE CHECKOUT SHIPPING & CUSTOMER SYNCHRONIZATION
 * Dayana Barboza Art / The Amazing Project
 *
 * Stripe Checkout collects shipping & phone during the hosted flow, but does
 * not automatically copy them onto `PaymentIntent.shipping` / `metadata` or
 * `Customer`. This idempotent server helper enriches both records so Dayana
 * sees full recipient details directly in the Stripe mobile app.
 * ─────────────────────────────────────────────────────────────────────────────
 */

function formatShippingAddress(address: {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
} | null | undefined): string {
  if (!address) return '';

  const stateZip = [address.state, address.postal_code]
    .filter(Boolean)
    .join(' ');

  return [
    address.line1,
    address.line2,
    address.city,
    stateZip || null,
    address.country,
  ]
    .filter(Boolean)
    .join(', ');
}

export async function syncCheckoutShippingToStripe(
  sessionId: string
): Promise<{ synced: boolean; reason?: string }> {
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status !== 'paid') {
    return { synced: false, reason: `Payment status is ${session.payment_status}` };
  }

  // Extract shipping & contact details (Stripe SDK v23 Checkout.Session shape)
  const shippingDetails = session.collected_information?.shipping_details;
  const customerDetails = session.customer_details;

  const name = shippingDetails?.name || customerDetails?.name || '';
  const phone = customerDetails?.phone || '';
  const address = shippingDetails?.address || customerDetails?.address;
  const shippingAddressStr = formatShippingAddress(address);

  const shippingParam =
    address?.line1 && name
      ? {
          name,
          phone: phone || undefined,
          address: {
            line1: address.line1,
            line2: address.line2 || undefined,
            city: address.city || undefined,
            state: address.state || undefined,
            postal_code: address.postal_code || undefined,
            country: address.country || undefined,
          },
        }
      : undefined;

  // 1. Update PaymentIntent (preserve existing metadata like order_items)
  const paymentIntentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : null;

  if (paymentIntentId) {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    // Idempotency guard: skip update if shipping_address was already synced
    if (!paymentIntent.metadata?.shipping_address) {
      const nextMetadata: Record<string, string> = {
        ...paymentIntent.metadata,
      };

      if (name) {
        nextMetadata.shipping_name = name.slice(0, 450);
      }
      if (shippingAddressStr) {
        nextMetadata.shipping_address = shippingAddressStr.slice(0, 450);
      }
      if (phone) {
        nextMetadata.shipping_phone = phone.slice(0, 450);
      }

      await stripe.paymentIntents.update(paymentIntentId, {
        ...(shippingParam ? { shipping: shippingParam } : {}),
        metadata: nextMetadata,
      });
    }
  }

  // 2. Update Customer profile with name, phone & shipping address
  const customerId =
    typeof session.customer === 'string' ? session.customer : null;

  if (customerId && (name || phone || shippingParam)) {
    await stripe.customers.update(customerId, {
      ...(name ? { name } : {}),
      ...(phone ? { phone } : {}),
      ...(shippingParam ? { shipping: shippingParam } : {}),
    });
  }

  return { synced: true };
}
