'use client';

import { useEffect, useRef } from 'react';
import { useCart } from '@/lib/cart';

/**
 * Runs once on mount when the user lands on the post-checkout success page:
 * 1. Clears the local shopping bag.
 * 2. Fires a non-blocking server sync for `session_id` (if present) so
 *    shipping & customer details are visible in the Stripe mobile app.
 */
export function ClearCartOnSuccess() {
  const { clearCart } = useCart();
  const hasRun = useRef(false);

  useEffect(() => {
    if (hasRun.current) return;
    hasRun.current = true;

    clearCart();

    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');

    if (sessionId && sessionId.startsWith('cs_')) {
      void fetch('/api/checkout/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      }).catch(() => {
        // Non-blocking: Stripe webhook serves as authoritative backup
      });
    }
  }, [clearCart]);

  return null;
}
