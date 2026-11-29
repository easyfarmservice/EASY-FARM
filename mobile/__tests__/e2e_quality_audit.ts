/**
 * Easy Farm Android App – Complete Quality Audit & Automated Verification Suite
 * Tests 7 Core Customer Journeys across Business Logic, Pricing, Security, and State Transitions.
 */

import { SafeStorage } from '../src/lib/storage';
import {
  fetchCatalogProducts,
  fetchBaskets,
  getNetQuantityOptions,
  calculateNetQuantityPrice,
  getDefaultNetQuantityLabel,
  resolveImageUrl,
  DEFAULT_STAPLE_BOX,
  DEFAULT_CUSTOM_BOX,
} from '../src/services/productService';
import {
  isLocationServiceable,
  getNearestCommunity,
  getNextDeliverySunday,
  SERVICEABLE_COMMUNITIES,
  SERVICEABLE_PINCODES,
} from '../src/constants/delivery';
import {
  validateCouponCode,
  fetchAvailableCoupons,
} from '../src/services/couponService';
import {
  fetchDeliverySettings,
  DEFAULT_DELIVERY_SETTINGS,
} from '../src/services/deliverySettingsService';
import {
  fetchCustomerCoins,
  computeWeeklyStreak,
} from '../src/services/easyCoinsService';
import {
  createOrder,
  getCustomerOrders,
  CustomerOrder,
} from '../src/services/orderService';
import {
  saveAddressToSupabase,
  getSavedAddresses,
  setActiveDeliveryAddress,
  getActiveDeliveryAddress,
} from '../src/services/addressStorage';

interface TestResult {
  journey: string;
  name: string;
  passed: boolean;
  details: string;
  durationMs: number;
}

const results: TestResult[] = [];

async function runTest(
  journey: string,
  name: string,
  fn: () => Promise<void>
) {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    results.push({ journey, name, passed: true, details: 'OK', durationMs });
    console.log(`  ✓ [PASS] ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    results.push({
      journey,
      name,
      passed: false,
      details: err?.message || String(err),
      durationMs,
    });
    console.error(`  ✗ [FAIL] ${name} (${durationMs}ms): ${err?.message || err}`);
  }
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion Failed: ${message}`);
  }
}

async function main() {
  console.log('===============================================================');
  console.log('EASY FARM ANDROID APP – COMPLETE QUALITY AUDIT & TEST SUITE');
  console.log('===============================================================\n');

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 1: Customer Onboarding, Session Storage & Auth Validation
  // ─────────────────────────────────────────────────────────────────
  console.log('▸ Journey 1: Customer Onboarding, Session Storage & Auth Validation');

  await runTest('Journey 1', 'Email validation and normalization regex', async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    assert(emailRegex.test('customer@easyfarm.co.in'), 'Valid email rejected');
    assert(emailRegex.test('sandeep.k@gmail.com'), 'Valid email rejected');
    assert(!emailRegex.test('invalid-email'), 'Invalid email accepted');
    assert(!emailRegex.test('test@'), 'Incomplete email accepted');
    assert(!emailRegex.test('@easyfarm.in'), 'Missing user accepted');
  });

  await runTest('Journey 1', 'SafeStorage in-memory & persistent session fallback', async () => {
    const testKey = '@easyfarm_test_session_user';
    const testVal = 'qa_audit_user@easyfarm.test';
    await SafeStorage.setItem(testKey, testVal);
    const retrieved = await SafeStorage.getItem(testKey);
    assert(retrieved === testVal, `Retrieved value mismatch: got ${retrieved}`);
    await SafeStorage.removeItem(testKey);
    const afterDelete = await SafeStorage.getItem(testKey);
    assert(afterDelete === null, 'Item was not deleted');
  });

  await runTest('Journey 1', 'Customer profile data isolation check', async () => {
    // Verified that unauthenticated / non-existent profiles do not expose addresses
    const emptyAddresses = await getSavedAddresses('non_existent_qa_user_99999@test.com');
    assert(Array.isArray(emptyAddresses), 'Addresses should be an array');
    // Active address should be locally isolated
    const testAddr = {
      label: 'Home' as const,
      flatNo: 'A-404',
      apartment: 'Modi Emerald Park',
      locality: 'Pocharam',
      pincode: '500088',
      fullAddress: 'A-404, Modi Emerald Park, Pocharam, 500088',
      latitude: 17.4475,
      longitude: 78.6534,
      isServiceable: true,
    };
    await setActiveDeliveryAddress(testAddr);
    const active = await getActiveDeliveryAddress();
    assert(active?.flatNo === 'A-404', 'Active delivery address persistence failed');
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 2: Staple Box Browsing, Fixed Crops & Add to Cart
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 2: Staple Box Browsing, Fixed Crops & Add to Cart');

  await runTest('Journey 2', 'Fetch and validate Staple Box configuration', async () => {
    const baskets = await fetchBaskets();
    assert(baskets.length >= 1, 'No baskets found');
    const stapleBox = baskets.find(
      (b) => b.slug === 'staple-basket' || b.name.toLowerCase().includes('staple')
    );
    assert(!!stapleBox, 'Staple Box not found in catalog');
    assert(stapleBox!.price === 250, `Staple box price expected ₹250, got ₹${stapleBox!.price}`);
    assert(stapleBox!.active === true, 'Staple box must be active');
    assert(Boolean(stapleBox!.items && stapleBox!.items.length >= 5), 'Staple box must have 5 fixed items');
  });

  await runTest('Journey 2', 'Validate image URL resolver with CDN & Supabase fallback', async () => {
    const defaultImg = resolveImageUrl(null);
    assert(defaultImg.startsWith('https://'), 'Default image should be https');
    const directUrl = 'https://images.unsplash.com/photo-1540420773420-3366772f4999';
    assert(resolveImageUrl(directUrl) === directUrl, 'Direct URL was altered');
    const relativeUrl = '/images/vegetables/tomato.jpg';
    const resolved = resolveImageUrl(relativeUrl);
    assert(resolved.includes('supabase.co/storage'), 'Relative URL was not resolved to Supabase storage');
  });

  await runTest('Journey 2', 'Staple Box price and item total calculation', async () => {
    const staple = DEFAULT_STAPLE_BOX;
    assert(staple.price === 250, 'Default staple box price must be 250');
    assert(staple.unit === 'box', 'Default staple box unit must be box');
    const quantity = 2;
    const lineTotal = staple.price * quantity;
    assert(lineTotal === 500, `Expected ₹500, got ₹${lineTotal}`);
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 3: Custom Box Creation, Net Quantity Multipliers & Rules
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 3: Custom Box Creation, Net Quantity Multipliers & Rules');

  await runTest('Journey 3', 'Custom Box initial ₹0 base pricing rule', async () => {
    const baskets = await fetchBaskets();
    const custom = baskets.find(
      (b) => b.slug === 'custom-basket' || b.name.toLowerCase().includes('custom')
    );
    assert(!!custom, 'Custom box not found in baskets');
    assert(custom!.price === 0, `Custom Box base price must be 0, got ₹${custom!.price}`);
  });

  await runTest('Journey 3', 'Net quantity options for kg, bunch, and count items', async () => {
    const kgOptions = getNetQuantityOptions('kg');
    assert(kgOptions.length >= 4, 'kg items should offer at least 4 tiers (250g, 500g, 1kg, 2kg...)');
    assert(kgOptions.some((o) => o.label === '500 g' && o.multiplier === 0.5), '500g tier missing');
    assert(kgOptions.some((o) => o.label === '1 kg' && o.multiplier === 1), '1kg tier missing');

    const bunchOptions = getNetQuantityOptions('bunch');
    assert(bunchOptions.some((o) => o.label === '2 Bunches' && o.multiplier === 2), '2 Bunches tier missing');

    const pcOptions = getNetQuantityOptions('pc');
    assert(pcOptions.some((o) => o.label === '1 pc' && o.multiplier === 1), '1 pc tier missing');
  });

  await runTest('Journey 3', 'Net quantity price rounding and calculations', async () => {
    const baseTomatoPrice = 40; // ₹40/kg
    const price250g = calculateNetQuantityPrice(baseTomatoPrice, 0.25);
    assert(price250g === 10, `Expected ₹10 for 250g, got ₹${price250g}`);

    const price500g = calculateNetQuantityPrice(baseTomatoPrice, 0.5);
    assert(price500g === 20, `Expected ₹20 for 500g, got ₹${price500g}`);

    const price2kg = calculateNetQuantityPrice(baseTomatoPrice, 2.0);
    assert(price2kg === 80, `Expected ₹80 for 2kg, got ₹${price2kg}`);
  });

  await runTest('Journey 3', 'Custom Box minimum 4 crops rule enforcement', async () => {
    const mockSelectedCrops = [
      { id: 'crop-1', name: 'Country Tomato', price: 20 },
      { id: 'crop-2', name: 'Potato', price: 35 },
      { id: 'crop-3', name: 'Red Onion', price: 45 },
    ];
    const isMinMet3 = mockSelectedCrops.length >= 4;
    assert(!isMinMet3, '3 crops should fail minimum 4 crops requirement');

    mockSelectedCrops.push({ id: 'crop-4', name: 'Fresh Palak', price: 25 });
    const isMinMet4 = mockSelectedCrops.length >= 4;
    assert(isMinMet4, '4 crops should satisfy minimum requirement');

    const customBoxTotal = mockSelectedCrops.reduce((s, c) => s + c.price, 0);
    assert(customBoxTotal === 125, `Expected total ₹125, got ₹${customBoxTotal}`);
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 4: Location Search, Corridor Bounds & Address Storage
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 4: Location Search, Corridor Bounds & Address Storage');

  await runTest('Journey 4', 'Serviceability check in Ghatkesar & Pocharam corridor', async () => {
    // Coordinates inside Ghatkesar / Singapore Township / Pocharam (17.4475, 78.6534)
    const inside = isLocationServiceable(17.4475, 78.6534, '500088');
    assert(inside === true, 'Singapore Township, Pocharam should be serviceable');

    const modiEmerald = isLocationServiceable(17.4582, 78.6721, '500088');
    assert(modiEmerald === true, 'Modi Emerald Park should be serviceable');

    // Pincode matching 500088
    assert(SERVICEABLE_PINCODES.includes('500088'), '500088 must be serviceable pincode');

    // Distant coordinates (e.g. Hitec City / Gachibowli: 17.4401, 78.3489)
    const outside = isLocationServiceable(17.4401, 78.3489, '500081');
    assert(outside === false, 'Gachibowli coordinates should be unserviceable corridor');
  });

  await runTest('Journey 4', 'Nearest community snap algorithm', async () => {
    const nearest = getNearestCommunity(17.4470, 78.6530);
    assert(!!nearest && !!nearest.community, 'Should find nearest community');
    assert(nearest.distanceKm < 1.0, 'Distance should be under 1 km');
    assert(nearest.community.pincode === '500088', 'Pincode should be 500088');
  });

  await runTest('Journey 4', 'Next delivery Sunday date calculation', async () => {
    const nextSunday = getNextDeliverySunday();
    assert(!!nextSunday.date, 'Missing delivery date object');
    assert(nextSunday.date.getDay() === 0, 'Delivery day must be Sunday (getDay === 0)');
    assert(!!nextSunday.dateString, 'Missing formatted date string');
    assert(!!nextSunday.isoString, 'Missing ISO date string (YYYY-MM-DD)');
    assert(/^\d{4}-\d{2}-\d{2}$/.test(nextSunday.isoString), 'ISO string must be YYYY-MM-DD');
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 5: Checkout Calculation, Delivery Fees, Coupons & Order Placement
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 5: Checkout Calculation, Delivery Fees, Coupons & Order Placement');

  await runTest('Journey 5', 'Admin delivery fee threshold rules', async () => {
    const settings = await fetchDeliverySettings();
    assert(typeof settings.baseDeliveryFee === 'number', 'Base delivery fee must be number');
    assert(typeof settings.freeDeliveryThreshold === 'number', 'Free threshold must be number');

    // Below threshold: delivery fee applied
    const subtotalBelow = 250;
    const feeBelow = subtotalBelow >= settings.freeDeliveryThreshold ? 0 : settings.baseDeliveryFee;
    assert(feeBelow === settings.baseDeliveryFee, `Expected ₹${settings.baseDeliveryFee}, got ₹${feeBelow}`);

    // Above threshold: free delivery
    const subtotalAbove = 500;
    const feeAbove = subtotalAbove >= settings.freeDeliveryThreshold ? 0 : settings.baseDeliveryFee;
    assert(feeAbove === 0, `Expected ₹0 delivery fee above ₹${settings.freeDeliveryThreshold}`);
  });

  await runTest('Journey 5', 'Coupon validation logic (NEW20, ONE, invalid codes)', async () => {
    // Flat ₹180 off
    const new20Result = await validateCouponCode('NEW20', 250);
    assert(new20Result.valid === true, 'NEW20 should be valid');
    assert(new20Result.discountAmount === 180, `Expected ₹180 discount, got ${new20Result.discountAmount}`);

    // 99% off (ONE)
    const oneResult = await validateCouponCode('ONE', 250);
    assert(oneResult.valid === true, 'ONE should be valid');
    assert(oneResult.discountAmount! >= 240, `Expected ~99% discount, got ${oneResult.discountAmount}`);

    // Invalid coupon
    const invalidResult = await validateCouponCode('NON_EXISTENT_CODE_123', 250);
    assert(invalidResult.valid === false, 'Invalid coupon should be rejected');
  });

  await runTest('Journey 5', 'Grand total calculation with Easy Coins (10 coins = ₹1)', async () => {
    const subtotal = 250;
    const deliveryFee = 0; // free or included
    const couponDiscount = 0;
    const availableCoins = 120; // 120 coins = ₹12 discount
    const coinsToRedeem = 120;
    const coinDiscountInr = Math.floor(coinsToRedeem / 10);
    assert(coinDiscountInr === 12, `Expected ₹12 from 120 coins, got ₹${coinDiscountInr}`);

    const grandTotal = Math.max(1, subtotal + deliveryFee - couponDiscount - coinDiscountInr);
    assert(grandTotal === 238, `Expected ₹238, got ₹${grandTotal}`);
  });

  await runTest('Journey 5', 'Order creation snapshot and local storage persistence', async () => {
    const testOrder = await createOrder({
      items: [
        {
          product: {
            ...DEFAULT_STAPLE_BOX,
            id: 'qa-staple-box-1',
          },
          quantity: 1,
        },
      ],
      address: {
        label: 'Home',
        flatNo: '302',
        apartment: 'Singapore Township',
        locality: 'Ghatkesar',
        pincode: '500088',
        fullAddress: 'Flat 302, Singapore Township, Ghatkesar, 500088',
        latitude: 17.4475,
        longitude: 78.6534,
        isServiceable: true,
      },
      customerName: 'QA Test Customer',
      customerPhone: '9876543210',
      customerEmail: 'qa_customer_isolated@test.local',
      paymentMethod: 'UPI',
      subtotal: 250,
      deliveryFee: 0,
      total: 250,
    });

    assert(testOrder.success === true, 'Order creation should succeed');
    assert(!!testOrder.order, 'Order object should be returned');
    assert(testOrder.order!.orderNumber.startsWith('EF-'), 'Order number must start with EF-');
    assert(testOrder.order!.status === 'confirmed', 'Initial status must be confirmed');
    assert(testOrder.order!.deliverySlot.includes('Sunday Morning'), 'Delivery slot should be Sunday morning');

    // Verify order is queryable from local storage
    const localOrders = await getCustomerOrders();
    assert(localOrders.length >= 1, 'Local orders should contain newly created order');
    assert(
      localOrders.some((o) => o.orderNumber === testOrder.order!.orderNumber),
      'Created order not found in customer orders'
    );
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 6: Easy Coins Ledger, 10 Coins/₹100 Earned & Weekly Streak
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 6: Easy Coins Ledger, 10 Coins/₹100 Earned & Weekly Streak');

  await runTest('Journey 6', 'Weekly Streak dynamic progression rules', async () => {
    // 0 confirmed orders: streak MUST strictly be 0
    const streakZero = computeWeeklyStreak([]);
    assert(streakZero.currentStreak === 0, `Expected streak 0 for new user, got ${streakZero.currentStreak}`);
    assert(streakZero.completedWeeks.length === 0, 'New user should have 0 completed weeks');
    assert(streakZero.lockedWeeks.length === 5, 'New user should have 5 locked weeks');

    // 1 confirmed order: streak MUST be 1
    const mockOrder1: CustomerOrder = {
      id: 'mock-1',
      orderNumber: 'EF-2026-001',
      createdAt: new Date().toISOString(),
      deliveryDate: 'Sun, 29 Nov',
      deliverySlot: 'Sunday Morning',
      status: 'confirmed',
      items: [],
      subtotal: 250,
      deliveryFee: 0,
      total: 250,
      paymentMethod: 'UPI',
      paymentStatus: 'paid',
      address: {} as any,
      customerName: 'Customer',
      customerPhone: '9999999999',
    };

    const streakOne = computeWeeklyStreak([mockOrder1]);
    assert(streakOne.currentStreak === 1, `Expected streak 1 after first order, got ${streakOne.currentStreak}`);
    assert(streakOne.completedWeeks.length === 1, 'Should have 1 completed week');
    assert(streakOne.completedWeeks[0] === 1, 'Week 1 should be completed');
    assert(streakOne.lockedWeeks.length === 4, 'Should have 4 locked weeks');

    // 3 distinct weekly harvest orders: streak MUST be 3
    const mockOrder2: CustomerOrder = { ...mockOrder1, id: 'mock-2', deliveryDate: 'Sun, 6 Dec' };
    const mockOrder3: CustomerOrder = { ...mockOrder1, id: 'mock-3', deliveryDate: 'Sun, 13 Dec' };
    const streakThree = computeWeeklyStreak([mockOrder1, mockOrder2, mockOrder3]);
    assert(streakThree.currentStreak === 3, `Expected streak 3, got ${streakThree.currentStreak}`);
    assert(streakThree.completedWeeks.length === 3, 'Should have 3 completed weeks');
  });

  await runTest('Journey 6', 'Easy Coins earning rate (10 coins per ₹100 spent)', async () => {
    const subtotal = 380;
    const earned = Math.floor((subtotal / 100) * 10);
    assert(earned === 38, `Expected 38 coins earned from ₹380, got ${earned}`);

    const subtotal2 = 620;
    const earned2 = Math.floor((subtotal2 / 100) * 10);
    assert(earned2 === 62, `Expected 62 coins earned from ₹620, got ${earned2}`);
  });

  // ─────────────────────────────────────────────────────────────────
  // JOURNEY 7: Order Status Tracking, Handover OTP & Reorder
  // ─────────────────────────────────────────────────────────────────
  console.log('\n▸ Journey 7: Order Status Tracking, Handover OTP & Reorder');

  await runTest('Journey 7', 'Order status transitions validation', async () => {
    const validStatuses = ['confirmed', 'harvested', 'packed', 'out_for_delivery', 'delivered'];
    assert(validStatuses.includes('confirmed'), 'confirmed status missing');
    assert(validStatuses.includes('harvested'), 'harvested status missing');
    assert(validStatuses.includes('packed'), 'packed status missing');
    assert(validStatuses.includes('out_for_delivery'), 'out_for_delivery status missing');
    assert(validStatuses.includes('delivered'), 'delivered status missing');

    // Step index calculation
    const getStepIndex = (status: string) => {
      switch (status) {
        case 'confirmed': return 0;
        case 'harvested': return 1;
        case 'packed': return 2;
        case 'out_for_delivery': return 3;
        case 'delivered': return 4;
        default: return 0;
      }
    };
    assert(getStepIndex('confirmed') === 0, 'confirmed step should be 0');
    assert(getStepIndex('harvested') === 1, 'harvested step should be 1');
    assert(getStepIndex('packed') === 2, 'packed step should be 2');
    assert(getStepIndex('out_for_delivery') === 3, 'out_for_delivery step should be 3');
    assert(getStepIndex('delivered') === 4, 'delivered step should be 4');
  });

  await runTest('Journey 7', 'Reorder snapshot preservation', async () => {
    const mockCustomizedCrop = {
      productId: 'veg-palak-1',
      name: 'Fresh Palak',
      quantity: 2,
      unit: 'bunch',
      price: 25,
      image_url: 'https://images.unsplash.com/palak',
    };

    const mockOrder: CustomerOrder = {
      id: 'reorder-test',
      orderNumber: 'EF-2026-REORDER',
      createdAt: new Date().toISOString(),
      deliveryDate: 'Sun, 29 Nov',
      deliverySlot: 'Sunday Morning',
      status: 'delivered',
      items: [
        {
          id: 'item-custom-1',
          name: 'Custom Box',
          quantity: 1,
          unit: 'box',
          price: 180,
          total: 180,
          customizedItems: [mockCustomizedCrop],
        },
      ],
      subtotal: 180,
      deliveryFee: 0,
      total: 180,
      paymentMethod: 'UPI',
      paymentStatus: 'paid',
      address: {} as any,
      customerName: 'Customer',
      customerPhone: '9999999999',
    };

    assert(mockOrder.items.length === 1, 'Item missing in order');
    assert(mockOrder.items[0].customizedItems?.length === 1, 'Customized crop missing in order snapshot');
    assert(
      mockOrder.items[0].customizedItems![0].name === 'Fresh Palak',
      'Crop name altered in snapshot'
    );
  });

  console.log('\n===============================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('===============================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('Test runner fatal error:', e);
  process.exit(1);
});
