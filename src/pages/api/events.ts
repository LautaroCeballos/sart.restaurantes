import type { APIRoute } from 'astro';

/**
 * Coleta mínima de eventos para provar valor ao restaurante.
 * Sem cookies, sem PII: só tipo de evento, slug, prato e mesa.
 * Em produção, troque o console.info por um INSERT na tabela `events`.
 */

const ALLOWED_TYPES = new Set([
  'menu_view',
  'dish_view',
  'ar_view',
  'order_click',
  'qr_page_view',
]);

interface Payload {
  type: string;
  slug?: string;
  dish?: string;
  table?: string;
}

function isShortString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

export const POST: APIRoute = async ({ request }) => {
  const text = await request.text();

  if (text.length > 2048) {
    return new Response(null, { status: 413 });
  }

  let payload: Payload;

  try {
    payload = JSON.parse(text) as Payload;
  } catch {
    return new Response(null, { status: 400 });
  }

  if (!payload || !ALLOWED_TYPES.has(payload.type)) {
    return new Response(null, { status: 400 });
  }

  if (!isShortString(payload.slug, 80)) {
    return new Response(null, { status: 400 });
  }

  const event = {
    type: payload.type,
    slug: payload.slug,
    dish: isShortString(payload.dish, 80) ? payload.dish : undefined,
    table: isShortString(payload.table, 10) ? payload.table : undefined,
    at: new Date().toISOString(),
  };

  console.info('[event]', JSON.stringify(event));

  return new Response(null, { status: 204 });
};
