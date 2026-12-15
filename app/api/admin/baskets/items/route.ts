import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { UnifiedBasketService } from '@/services/unified-basket.service';
import { invalidateBasketsCache } from '@/services/basket.service';
import { verifyAdminAuth } from '@/lib/security/auth-guard';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function POST(req: NextRequest) {
  const rateCheck = checkRateLimit(req, 40, 60);
  if (!rateCheck.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await verifyAdminAuth(req);
  if (!auth.authorized || auth.response) {
    return auth.response || NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { basketId, items } = body;

    if (!basketId || !Array.isArray(items)) {
      return NextResponse.json({ error: 'basketId and items array are required' }, { status: 400 });
    }

    const result = await UnifiedBasketService.updateBasketItems(basketId, items);

    invalidateBasketsCache();
    try {
      revalidatePath('/');
      revalidatePath('/baskets');
      revalidatePath('/baskets/staple-basket');
      revalidatePath('/baskets/staple-box');
    } catch {}

    return NextResponse.json({
      success: true,
      count: result.count,
      calculatedDailyPrice: result.calculatedDailyPrice,
      calculatedComparePrice: result.calculatedComparePrice,
    });
  } catch (error: any) {
    console.error('[API/admin/baskets/items] POST Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update basket items' },
      { status: 500 }
    );
  }
}
