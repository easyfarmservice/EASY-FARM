import { NextResponse } from 'next/server';
import { UnifiedBasketService } from '@/services/unified-basket.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const allProducts = await UnifiedBasketService.getAllProducts();
    const activeProducts = allProducts
      .filter((p) => p.active !== false)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        price: Number(p.price) || 35,
        unit: p.unit || 'kg',
        market_price: p.market_price ? Number(p.market_price) : undefined,
        image_url: p.image_url || '/images/hero-vegetables.png',
        active: true,
      }));

    return NextResponse.json({ success: true, products: activeProducts });
  } catch (err: any) {
    console.error('[API/products] GET error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load products' },
      { status: 500 }
    );
  }
}
