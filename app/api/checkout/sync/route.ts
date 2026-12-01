import { NextResponse } from 'next/server';
import { syncCheckoutShippingToStripe } from '@/lib/stripe-sync';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/checkout/sync
 *
 * Client-triggered, server-verified synchronization endpoint invoked on the
 * post-checkout success screen. Never trusts address data from the client —
 * uses `sessionId` solely to query Stripe's authoritative Checkout Session.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const SESSION_ID_REGEX = /^cs_(?:test_|live_)?[A-Za-z0-9_]+$/;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON in request body.' },
        { status: 400 }
      );
    }

    const { sessionId } = (body ?? {}) as Record<string, unknown>;

    if (
      typeof sessionId !== 'string' ||
      !sessionId.startsWith('cs_') ||
      sessionId.length > 255 ||
      !SESSION_ID_REGEX.test(sessionId)
    ) {
      return NextResponse.json(
        { ok: false, error: 'Invalid Stripe Checkout sessionId.' },
        { status: 400 }
      );
    }

    await syncCheckoutShippingToStripe(sessionId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[Checkout Sync Error]:', error);
    return NextResponse.json(
      { ok: false, error: 'Failed to synchronize checkout session.' },
      { status: 500 }
    );
  }
}
