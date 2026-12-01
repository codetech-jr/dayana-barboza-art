import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { syncCheckoutShippingToStripe } from '@/lib/stripe-sync';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/webhooks/stripe
 *
 * Authoritative Stripe Webhook handler (backup for `/api/checkout/sync`).
 * - Verifies `stripe-signature` when `STRIPE_WEBHOOK_SECRET` is configured.
 * - Handles `checkout.session.completed` idempotently by re-fetching the
 *   Checkout Session directly from Stripe via `syncCheckoutShippingToStripe`.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    let event: Stripe.Event;

    if (webhookSecret) {
      const signature = request.headers.get('stripe-signature');
      if (!signature) {
        return NextResponse.json(
          { error: 'Missing stripe-signature header.' },
          { status: 400 }
        );
      }

      try {
        event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
      } catch (err) {
        console.error('[Stripe Webhook Signature Error]:', err);
        return NextResponse.json(
          { error: 'Invalid Stripe webhook signature.' },
          { status: 400 }
        );
      }
    } else {
      try {
        event = JSON.parse(rawBody) as Stripe.Event;
      } catch {
        return NextResponse.json(
          { error: 'Invalid JSON webhook payload.' },
          { status: 400 }
        );
      }
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data?.object as { id?: unknown } | undefined;
      if (typeof session?.id === 'string' && session.id.startsWith('cs_')) {
        await syncCheckoutShippingToStripe(session.id);
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Stripe Webhook Error]:', error);
    return NextResponse.json(
      { error: 'Webhook handler failed.' },
      { status: 500 }
    );
  }
}
