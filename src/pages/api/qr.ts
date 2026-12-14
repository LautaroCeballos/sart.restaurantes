import type { APIRoute } from 'astro';
import QRCode from 'qrcode';

export const GET: APIRoute = async ({ url }) => {
  const data = url.searchParams.get('data');

  if (!data || data.length > 512) {
    return new Response('Parâmetro "data" ausente ou muito longo.', { status: 400 });
  }

  const requested = Number(url.searchParams.get('size') ?? 320);
  const size = Number.isFinite(requested)
    ? Math.min(Math.max(Math.round(requested), 120), 1024)
    : 320;

  try {
    const svg = await QRCode.toString(data, {
      type: 'svg',
      margin: 1,
      width: size,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0b0d12',
        light: '#ffffff',
      },
    });

    return new Response(svg, {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'public, max-age=86400, s-maxage=604800',
      },
    });
  } catch {
    return new Response('Não foi possível gerar o QR code.', { status: 500 });
  }
};
