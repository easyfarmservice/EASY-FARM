import { NextRequest, NextResponse, after } from 'next/server';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { EmailService } from '@/services/email.service';
import { EasyCoinsService } from '@/services/easy-coins.service';

export async function POST(req: NextRequest) {
  try {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keySecret) {
      console.error('[Razorpay Verify] Missing RAZORPAY_KEY_SECRET');
      return NextResponse.json(
        { success: false, error: 'Razorpay secret key not configured on server' },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const orderId = body.razorpay_order_id || body.order_id;
    const paymentId = body.razorpay_payment_id || body.payment_id;
    const signature = body.razorpay_signature || body.signature;

    let confirmedRewardData: any = null;
    let coinsEarned = 0;

    // Validate missing fields
    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required fields: order_id, payment_id, and signature are required',
        },
        { status: 400 }
      );
    }

    // Generate expected HMAC-SHA256 signature
    const hmac = crypto.createHmac('sha256', keySecret);
    hmac.update(`${orderId}|${paymentId}`);
    const expectedSignature = hmac.digest('hex');

    // Constant-time string comparison to prevent timing attacks
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');

    const isValid =
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!isValid) {
      console.warn('[Razorpay Verify] Signature mismatch for order:', orderId);
      return NextResponse.json(
        {
          success: false,
          error: 'Payment verification failed: Invalid signature',
        },
        { status: 400 }
      );
    }

    const appOrderId = body.app_order_id || body.appOrderId;

    // Update order and payment records in database
    try {
      const supabaseAdmin = createAdminClient();

      // 1. Look up payment by Razorpay order ID (with order relation if present)
      const { data: payRow } = await supabaseAdmin
        .from('payments')
        .select('id, order_id, amount')
        .eq('provider_order_id', orderId)
        .maybeSingle();

      let targetDbOrderId = payRow?.order_id || null;

      // 2. Look up order record (use direct primary key when available)
      const confirmedAt = new Date().toISOString();
      const targetQuery = targetDbOrderId
        ? supabaseAdmin.from('orders').select('id, notes, customer_id').eq('id', targetDbOrderId).maybeSingle()
        : appOrderId
          ? supabaseAdmin.from('orders').select('id, notes, customer_id').ilike('notes', `%${appOrderId}%`).maybeSingle()
          : supabaseAdmin.from('orders').select('id, notes, customer_id').ilike('notes', `%${orderId}%`).maybeSingle();

      const { data: ordRecord } = await targetQuery;
      let orderNotes: any = {};
      if (ordRecord?.notes) {
        try {
          if (ordRecord.notes.startsWith('{')) orderNotes = JSON.parse(ordRecord.notes);
          else orderNotes = { originalNotes: ordRecord.notes };
        } catch {
          orderNotes = { originalNotes: ordRecord.notes };
        }
      }
      orderNotes.timeline = {
        ...(orderNotes.timeline || {}),
        confirmed_at: confirmedAt,
      };

      // Update payment captured + order confirmed IN PARALLEL before returning fast response
      const criticalUpdates: Promise<any>[] = [];
      if (payRow?.id) {
        criticalUpdates.push(
          Promise.resolve(
            supabaseAdmin
              .from('payments')
              .update({
                status: 'captured',
                provider_payment_id: paymentId,
                signature,
                method: 'razorpay',
                updated_at: confirmedAt,
              })
              .eq('id', payRow.id)
          )
        );
      }
      if (ordRecord?.id) {
        criticalUpdates.push(
          Promise.resolve(
            supabaseAdmin
              .from('orders')
              .update({
                status: 'confirmed',
                updated_at: confirmedAt,
                notes: JSON.stringify(orderNotes),
              })
              .eq('id', ordRecord.id)
          )
        );
      }
      if (criticalUpdates.length > 0) {
        await Promise.all(criticalUpdates);
      }

      // 3 + 4. Run Easy Coins settlement, Confirmation Email, and Push Notifications in background via Next.js after()
      // so the customer sees the Order Confirmed screen immediately instead of waiting 2–5s on external APIs.
      const appOrderRef = appOrderId || orderNotes.orderNumber || orderId;
      const customerProfileRef = (ordRecord as any)?.customer_id || orderNotes.customerId || 'guest-customer-default';
      const orderSubtotal = Number(orderNotes.subtotal || (payRow as any)?.amount || 0);
      const displayOrderId = orderNotes.orderNumber || appOrderId || orderId;
      const totalAmount = Number(orderNotes.total || (payRow as any)?.amount || 0);
      const customerEmail = orderNotes.customerEmail || '';
      const customerName = orderNotes.customerName || 'Valued Resident';
      const deliveryAddress =
        orderNotes.fullAddress ||
        `${orderNotes.flatNo || ''}, ${orderNotes.apartment || ''}, ${orderNotes.locality || ''} — ${orderNotes.pincode || ''}`.replace(
          /^[,\s]+|[,\s]+$/g,
          ''
        ) ||
        'Ghatkesar & Pocharam, Hyderabad (Active)';
      const emailItems = (orderNotes.items || []).map((i: any) => ({
        name: i.basketName || i.name || 'Weekly Harvest Basket',
        qty: i.quantity || 1,
        price: Number(i.unitPrice || i.price || totalAmount),
      }));
      const redeemedCoins = Number(orderNotes.coinsDiscount?.coinsUsed || 0);

      // Estimate coins earned immediately for response payload (exact idempotent settlement runs in after())
      coinsEarned = Math.floor((orderSubtotal / 100) * 10);

      after(async () => {
        try {
          await EasyCoinsService.processOrderCoinsSettlement({
            order_id: appOrderRef,
            customer_id: customerProfileRef,
            eligible_subtotal: orderSubtotal,
            discount_coins: redeemedCoins,
            discount_amount_inr: Number(orderNotes.coinsDiscount?.discountAmount || orderNotes.coinsDiscountAmount || 0),
            claimed_rewards: Array.isArray(orderNotes.claimedRewards)
              ? orderNotes.claimedRewards
              : orderNotes.claimedReward
                ? [orderNotes.claimedReward]
                : [],
            payment_id: paymentId,
          });
        } catch (settleErr) {
          console.warn('[Easy Coins] Order coins settlement notice:', settleErr);
        }

        if (customerEmail) {
          try {
            await EmailService.sendOrderConfirmation({
              toEmail: customerEmail,
              recipientName: customerName,
              orderId: displayOrderId,
              total: totalAmount,
              deliveryAddress,
              items:
                emailItems.length > 0
                  ? emailItems
                  : [{ name: 'Weekly Harvest Basket', qty: 1, price: totalAmount }],
            });
          } catch (emailErr) {
            console.warn('[Verify] Confirmation email sending notice:', emailErr);
          }
        }
      });
    } catch (dbErr) {
      console.warn('[Razorpay Verify] Order status update warning:', dbErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Payment verified and order confirmed successfully',
      order_id: orderId,
      payment_id: paymentId,
      coins_earned: coinsEarned,
      confirmed_reward: confirmedRewardData,
    });
  } catch (err: any) {
    console.error('[Razorpay Verify Error]:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error verifying payment signature' },
      { status: 500 }
    );
  }
}
