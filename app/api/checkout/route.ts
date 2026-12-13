// Starts a Dodo Payments checkout for VoiceLink OS Cloud. Only creates a hosted
// checkout page; the buyer pays on Dodo's page. Needs DODO_API_KEY and a
// DODO_PRODUCT_ID that exists in that Dodo account.
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const key = process.env.DODO_API_KEY?.trim();
  const product = process.env.DODO_PRODUCT_ID?.trim();
  if (!key || !product) return Response.json({ error: 'Checkout is not set up yet. Add DODO_PRODUCT_ID for the VoiceLink OS Cloud product.' }, { status: 501 });
  const base = key.startsWith('dodo_live_') || process.env.DODO_ENV === 'live' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com';
  const origin = new URL(req.url).origin;
  const res = await fetch(`${base}/checkouts`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ product_cart: [{ product_id: product, quantity: 1 }], return_url: `${origin}/console?purchase=done` }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.checkout_url) return Response.json({ error: j.message ?? `Dodo answered ${res.status}` }, { status: 502 });
  return Response.json({ url: j.checkout_url });
}
