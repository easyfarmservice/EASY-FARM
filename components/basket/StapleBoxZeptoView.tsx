'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Calendar,
  Clock,
  LayoutGrid,
  ShoppingBag,
  ArrowRight,
  X,
  Check,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import { Basket, Product } from '@/types/database';
import { useCart } from '@/components/cart/CartProvider';
import { ReviewBasketDrawer } from '@/components/cart/ReviewBasketDrawer';
import { getNextDeliveryDate } from '@/lib/constants';
import { getVegetableImageUrl } from '@/lib/utils/vegetable-images';

export interface StapleItem {
  id: string;
  name: string;
  slug?: string;
  price: number;
  market_price?: number | null;
  unit: string;
  quantity?: number | string;
  image_url?: string;
  active?: boolean;
  isSwapped?: boolean;
  replacedProductName?: string;
}

interface StapleBoxZeptoViewProps {
  basket: Basket;
  initialItems?: any[];
  allProducts?: Product[];
}

export function StapleBoxZeptoView({ basket, initialItems, allProducts = [] }: StapleBoxZeptoViewProps) {
  const { updateCustomizedBasket, totalItems: cartCount, items: cartItems } = useCart();

  const prodMap = useMemo(() => {
    const map = new Map<string, Product>();
    (allProducts || []).forEach((p) => {
      map.set(p.id, p);
      if (p.slug) {
        map.set(p.slug, p);
        map.set(`p-${p.slug}`, p);
      }
    });
    return map;
  }, [allProducts]);

  const parsedInitial = useMemo(() => {
    if (!initialItems || initialItems.length === 0) return [];
    const fixedOnly = initialItems.filter(
      (it: any) => it.is_fixed !== false && it.is_default !== false && !it.is_optional
    );
    const sourceList = fixedOnly.length > 0 ? fixedOnly : initialItems;
    return sourceList.map((it: any) => {
      const prod = it.product || prodMap.get(it.product_id) || prodMap.get(it.id) || {};
      return {
        id: prod.id || it.product_id || it.id,
        name: prod.name || it.product_name || it.name || 'Seasonal Item',
        price: Number(it.item_price || prod.price || it.price || 35),
        market_price: Number(it.compare_at_price || prod.market_price || Math.round(Number(it.item_price || prod.price || 35) * 1.25)),
        quantity: it.quantity || 1,
        unit: it.unit || prod.unit || 'kg',
        image_url: prod.image_url || it.image_url || '/images/hero-vegetables.png',
        active: prod.active !== false,
      };
    });
  }, [initialItems, prodMap]);

  // Map all active products into alternatives for the swap modal
  const initialAlternatives = useMemo(() => {
    if (!allProducts || allProducts.length === 0) return [];
    const currentIds = new Set(parsedInitial.map((i) => i.id));
    const currentNames = new Set(parsedInitial.map((i) => (i.name || '').toLowerCase().trim()));
    return allProducts
      .filter((p) => p.active !== false && !currentIds.has(p.id) && !currentNames.has((p.name || '').toLowerCase().trim()))
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        price: Number(p.price || 35),
        market_price: Number(p.market_price || Math.round(Number(p.price || 35) * 1.25)),
        quantity: 1,
        unit: p.unit || 'kg',
        image_url: p.image_url || '/images/hero-vegetables.png',
        active: true,
      }));
  }, [allProducts, parsedInitial]);

  const [basketDetails, setBasketDetails] = useState<Basket>(basket);
  const [defaultItems, setDefaultItems] = useState<StapleItem[]>(parsedInitial);
  const [currentItems, setCurrentItems] = useState<StapleItem[]>(parsedInitial);
  const [eligibleAlternatives, setEligibleAlternatives] = useState<StapleItem[]>(initialAlternatives);

  // Keep eligibleAlternatives synced whenever allProducts or parsedInitial changes
  useEffect(() => {
    if (initialAlternatives.length > 0) {
      setEligibleAlternatives(initialAlternatives);
    }
  }, [initialAlternatives]);

  // Swapping modal state
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [targetItemIndex, setTargetItemIndex] = useState<number | null>(null);
  const [selectedAltForModal, setSelectedAltForModal] = useState<StapleItem | null>(null);
  const [altSearchQuery, setAltSearchQuery] = useState('');

  // Cart / Review Drawer state
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);

  // Limits (allow customizing all 5 items according to customer wish)
  const [maxSwaps, setMaxSwaps] = useState(5);
  const [swapsUsed, setSwapsUsed] = useState(0);
  const [cutoffPassed, setCutoffPassed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Restore cart selections on mount ONLY if user actively swapped items and item count still matches live admin basket
  useEffect(() => {
    const existingStaple = cartItems.find((ci) => {
      const b = ci.basket || {};
      return b.id === basket.id || b.slug?.includes('staple') || b.id?.endsWith('1');
    });

    const savedList = existingStaple?.customizedItems;
    const hasUserSwaps = Boolean(savedList?.some((it: any) => it.isSwapped));
    const matchesLiveCount = savedList && parsedInitial.length > 0 && savedList.length === parsedInitial.length;

    if (savedList && savedList.length > 0 && hasUserSwaps && matchesLiveCount) {
      const restored = savedList.map((it: any) => ({
        id: it.productId || it.id,
        name: it.productName || it.name,
        price: Number(it.price || 35),
        market_price: Number(it.compare_at_price || Math.round(Number(it.price || 35) * 1.25)),
        quantity: it.quantity || 1,
        unit: it.unit || 'kg',
        image_url: it.image_url || '/images/hero-vegetables.png',
        active: true,
        isSwapped: Boolean(it.isSwapped),
        replacedProductName: it.replacedProductName,
      }));
      setCurrentItems(restored);
      setSwapsUsed(restored.filter((it: any) => it.isSwapped).length);
    }
  }, [cartItems, basket.id, parsedInitial.length]);

  // Dynamic delivery dates
  const [deliveryInfo, setDeliveryInfo] = useState({
    deliveryDateStr: 'Sun, 12 Oct',
    cutoffDateStr: 'Thu, 9 Oct',
  });

  useEffect(() => {
    try {
      const { deliveryDate, cutoffDate, isOrderingOpen } = getNextDeliveryDate();
      setDeliveryInfo({
        deliveryDateStr: deliveryDate.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }),
        cutoffDateStr: `${cutoffDate.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        })}, 11:00 PM`,
      });
      setCutoffPassed(!isOrderingOpen);
    } catch {
      // fallback
    }
  }, []);

  // Fetch latest weekly configuration from API/DB
  useEffect(() => {
    async function loadWeeklyConfig() {
      setErrorMsg(null);
      try {
        const lookupKey = basket.id || basket.slug || '33333333-0000-0000-0000-000000000001';
        const res = await fetch(`/api/baskets/${encodeURIComponent(lookupKey)}/weekly`, { cache: 'no-store' });
        const data = await res.json();

        if (data.success) {
          const liveBasketPrice = data.basketDailyPrice ?? data.basketPrice;
          if (liveBasketPrice) {
            setBasketDetails((prev) => ({
              ...prev,
              price: liveBasketPrice,
              compare_at_price: data.basketComparePrice ?? prev.compare_at_price,
            }));
          }
          setMaxSwaps(data.maxSwaps ?? 5);
          setSwapsUsed(data.swapsUsed ?? 0);
          if (typeof data.isCutoffPassed === 'boolean') {
            setCutoffPassed(data.isCutoffPassed);
          }

          // Default fixed items (seasonal staples)
          const defaults: StapleItem[] = (data.defaultItems || []).map((it: any) => ({
            id: it.productId || it.product_id || it.id,
            name: it.productName || it.name,
            price: Number(it.price) || 35,
            market_price: it.compare_at_price ?? it.market_price ?? Math.round(Number(it.price || 35) * 1.25),
            quantity: it.quantity || 1,
            unit: it.unit || 'kg',
            image_url: it.image_url || '/images/hero-vegetables.png',
            active: it.active !== false,
          }));
          if (defaults.length > 0) {
            setDefaultItems(defaults);
          }

          // Preserve user's swapped items ONLY if they swapped items and the basket item count still matches live admin items
          const existingCartStaple = cartItems.find((ci) => {
            const b = ci.basket || {};
            return b.id === basket.id || b.slug?.includes('staple') || b.id?.endsWith('1');
          });
          const savedCartItems = existingCartStaple?.customizedItems;
          const hasUserSwaps = Boolean(savedCartItems?.some((it: any) => it.isSwapped));
          const sameCountAsAdmin = savedCartItems && defaults.length > 0 && savedCartItems.length === defaults.length;

          if (!hasUserSwaps || !sameCountAsAdmin) {
            const current: StapleItem[] = (data.currentItems || data.defaultItems || []).map((it: any) => ({
              id: it.productId || it.product_id || it.id,
              name: it.productName || it.name,
              price: Number(it.price) || 35,
              market_price: it.compare_at_price ?? it.market_price ?? Math.round(Number(it.price || 35) * 1.25),
              quantity: it.quantity || 1,
              unit: it.unit || 'kg',
              image_url: it.image_url || '/images/hero-vegetables.png',
              active: it.active !== false,
              isSwapped: Boolean(it.isSwapped),
              replacedProductName: it.replacedProductName,
            }));
            if (current.length > 0) {
              setCurrentItems(current);
            }
          }

          // Eligible harvest alternatives (ALL active products)
          const alts: StapleItem[] = (data.eligibleAlternatives || []).map((it: any) => ({
            id: it.id || it.productId,
            name: it.name || it.productName,
            price: Number(it.price) || 35,
            market_price: it.compare_at_price ?? it.market_price ?? Math.round(Number(it.price || 35) * 1.25),
            quantity: it.quantity || 1,
            unit: it.unit || 'kg',
            image_url: it.image_url || '/images/hero-vegetables.png',
            active: it.active !== false,
          }));
          setEligibleAlternatives(alts);
        } else if (parsedInitial && parsedInitial.length > 0) {
          setDefaultItems(parsedInitial);
          const existingCartStaple = cartItems.find((ci) => {
            const b = ci.basket || {};
            return b.id === basket.id || b.slug?.includes('staple') || b.id?.endsWith('1');
          });
          if (!existingCartStaple?.customizedItems || existingCartStaple.customizedItems.length === 0) {
            setCurrentItems(parsedInitial);
          }
        }
      } catch (err) {
        console.error('Error loading staple box config:', err);
        if (parsedInitial.length === 0) {
          setErrorMsg('Unable to load live basket configuration. Please refresh.');
        }
      }
    }

    loadWeeklyConfig();
  }, [basket.id, basket.slug, parsedInitial, cartItems]);

  // Live dynamic basket price
  const basketTotal = useMemo(() => {
    if (currentItems.length === 0) return basketDetails.price || 185;
    return currentItems.reduce((acc, it) => acc + (it.price || 0), 0);
  }, [currentItems, basketDetails.price]);

  const swapsRemaining = Math.max(0, maxSwaps - swapsUsed);

  const currentSwapTarget = targetItemIndex !== null ? currentItems[targetItemIndex] : null;

  // Filter alternatives in swap modal based on quick search
  const filteredAlternatives = useMemo(() => {
    const q = altSearchQuery.toLowerCase().trim();
    const currentTargetId = currentSwapTarget?.id;
    const currentTargetName = (currentSwapTarget?.name || '').toLowerCase().trim();
    return eligibleAlternatives
      .filter((alt) => alt.id !== currentTargetId && (alt.name || '').toLowerCase().trim() !== currentTargetName)
      .filter((alt) => !q || alt.name.toLowerCase().includes(q) || (alt.slug || '').toLowerCase().includes(q));
  }, [eligibleAlternatives, currentSwapTarget, altSearchQuery]);

  // Open swap modal
  const handleOpenSwap = (index: number) => {
    if (cutoffPassed) {
      alert('Customization cutoff for this week has passed (Saturday 11:00 PM).');
      return;
    }
    setTargetItemIndex(index);
    setSelectedAltForModal(null);
    setAltSearchQuery('');
    setSwapModalOpen(true);
  };

  // Confirm replacement
  const handleConfirmSwap = () => {
    if (targetItemIndex === null || !selectedAltForModal) return;
    const target = currentItems[targetItemIndex];
    if (!target) return;

    if (!target.isSwapped && swapsRemaining <= 0) {
      alert(`You have reached the limit of ${maxSwaps} swaps for this box.`);
      return;
    }

    const alreadyInBox = currentItems.some(
      (it, idx) => idx !== targetItemIndex && it.id === selectedAltForModal.id
    );
    if (alreadyInBox) {
      alert(`'${selectedAltForModal.name}' is already included in your box.`);
      return;
    }

    const updated = [...currentItems];
    if (!target.isSwapped) {
      setSwapsUsed((prev) => prev + 1);
    }

    updated[targetItemIndex] = {
      ...selectedAltForModal,
      quantity: selectedAltForModal.quantity || 1,
      unit: selectedAltForModal.unit || 'kg',
      isSwapped: true,
      replacedProductName: target.isSwapped ? target.replacedProductName : target.name,
    };

    setCurrentItems(updated);
    setSwapModalOpen(false);
    setTargetItemIndex(null);
    setSelectedAltForModal(null);

    // Sync to cart automatically
    syncToCart(updated);
  };

  // Revert a swap back to default item
  const handleRevertSwap = (index: number) => {
    const original = defaultItems[index];
    if (!original) return;

    const updated = [...currentItems];
    updated[index] = { ...original, isSwapped: false, replacedProductName: undefined };
    setCurrentItems(updated);
    setSwapsUsed((prev) => Math.max(0, prev - 1));
    syncToCart(updated);
  };

  // Sync customized box state into CartProvider
  const syncToCart = (itemsToSync = currentItems) => {
    const total = itemsToSync.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
    const customizedBasket: Basket = {
      ...basketDetails,
      price: total > 0 ? total : (basketDetails.price || 185),
    };

    const cartPayload = itemsToSync.map((it) => ({
      productId: it.id,
      productName: it.name,
      quantity: Number(it.quantity) || 1,
      unit: it.unit || 'kg',
      price: Number(it.price) || 35,
      compare_at_price: it.market_price,
      image_url: it.image_url,
      isSwapped: it.isSwapped,
      replacedProductName: it.replacedProductName,
    }));

    updateCustomizedBasket(customizedBasket, cartPayload);
  };

  const handleReviewBasketClick = () => {
    syncToCart();
    setReviewDrawerOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBFBFA] text-slate-900 pb-44 md:pb-32">
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* ── 1. PREMIUM PRODUCE HERO BANNER ──────────────────────────────── */}
        <div className="relative rounded-3xl overflow-hidden border border-[#E6DECE] bg-gradient-to-r from-[#FAF6ED] via-[#F5EEE2] to-[#EAE0CF] shadow-xs p-6 sm:p-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Left Content */}
            <div className="md:col-span-7 space-y-4">
              <span className="text-[11px] font-black uppercase tracking-widest text-[#0C4A34] inline-block">
                THE ESSENTIALS, EVERY WEEK
              </span>

              <h1 className="text-3xl sm:text-5xl font-black text-[#0B3B2C] tracking-tight">
                {basketDetails.name || 'Staple Box'}
              </h1>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md">
                Fresh, seasonal and essential vegetables for your family — curated by our farmers.
              </p>

              {/* Floating Pill Info Strip */}
              <div className="pt-2">
                <div className="inline-flex flex-wrap items-center gap-3 sm:gap-4 bg-white/85 backdrop-blur-md px-4 py-2.5 rounded-full border border-white/80 shadow-xs text-xs font-semibold text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span>
                      <strong className="text-slate-900">Next Delivery:</strong> {deliveryInfo.deliveryDateStr}
                    </span>
                  </div>

                  <span className="text-slate-300 hidden sm:inline">|</span>

                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span>
                      <strong className="text-slate-900">Order Cutoff:</strong> {deliveryInfo.cutoffDateStr}
                    </span>
                  </div>

                  <span className="text-slate-300 hidden sm:inline">|</span>

                  <div className="flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span>{currentItems.length} Items Included</span>
                  </div>

                  <span className="text-slate-300 hidden sm:inline">|</span>

                  <div className="flex items-center gap-1.5 text-[#0C4A34] font-bold">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Up to {maxSwaps} Swaps</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Banner Card & Image */}
            <div className="md:col-span-5 relative flex items-center justify-center md:justify-end">
              {/* Fresh produce basket illustration / photo */}
              <div className="relative w-full max-w-[320px] aspect-[4/3] rounded-2xl overflow-hidden border border-white/80 shadow-md bg-white">
                <Image
                  src="/images/staple-box-banner.jpg"
                  alt="Fresh Easy Farm Harvest Wicker Basket"
                  fill
                  unoptimized
                  sizes="320px"
                  priority
                  className="object-cover"
                />

                {/* Floating Basket Price Card */}
                <div className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-md rounded-xl p-3 border border-white shadow-lg flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                      Basket Price
                    </span>
                    <span className="text-xl font-black text-[#0B3B2C]">
                      ₹{basketTotal}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleReviewBasketClick}
                    className="px-4 py-2 rounded-xl bg-[#0C4A34] hover:bg-[#093928] text-white font-bold text-xs transition shadow-sm flex items-center gap-1 active:scale-95"
                  >
                    <span>View Basket</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ERROR MSG */}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ── 2. YOUR WEEKLY VEGETABLES SECTION ──────────────────────────── */}
        <div className="space-y-3 scroll-mt-24" id="swapping-section">
          <div className="px-1" id="customize">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Your Weekly Vegetables
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {currentItems.length} essential vegetables, handpicked and packed for you.
            </p>
          </div>

          {/* White Card with Compact Horizontal Rows */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden divide-y divide-slate-100">
            {currentItems.map((item, idx) => (
              <div
                key={item.id + idx}
                className="flex items-center justify-between p-3.5 sm:p-5 hover:bg-slate-50/60 transition gap-4"
              >
                {/* Left: Vegetable Photo */}
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-[#F8F9FA] border border-slate-100 shrink-0 flex items-center justify-center">
                    <Image
                      src={getVegetableImageUrl(item.image_url, item.slug || item.name)}
                      alt={item.name}
                      fill
                      unoptimized
                      sizes="(max-width: 640px) 64px, 80px"
                      className="object-cover"
                    />
                  </div>

                  {/* Middle: Details */}
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {item.quantity ? `${item.quantity} ${item.unit || ''}` : item.unit || 'unit'}
                    </p>

                    {item.isSwapped && (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200/60 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <ArrowRightLeft className="w-2.5 h-2.5 text-amber-700" />
                          <span>Swapped from {item.replacedProductName}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRevertSwap(idx)}
                          className="text-[10px] font-semibold text-slate-400 hover:text-slate-700 underline"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Price & Swap Button */}
                <div className="flex items-center gap-4 sm:gap-8 shrink-0">
                  <div className="text-right">
                    <div className="text-sm sm:text-base font-black text-slate-900">
                      ₹{item.price}
                    </div>
                    {item.market_price && item.market_price > item.price ? (
                      <div className="text-[11px] font-medium text-slate-400">
                        Market: ₹{item.market_price}
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={cutoffPassed}
                    onClick={() => handleOpenSwap(idx)}
                    className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl border border-emerald-700/60 bg-white hover:bg-emerald-50/80 text-[#0C4A34] font-bold text-xs sm:text-sm transition shadow-2xs flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-800" />
                    <span>Swap</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* ── 3. FIXED BOTTOM BASKET SUMMARY (FLOATING PILL) ───────────────── */}
      <div className="fixed bottom-20 md:bottom-4 inset-x-3 sm:inset-x-4 z-[45] max-w-4xl mx-auto pointer-events-none">
        <div className="bg-[#0C4A34] text-white rounded-full sm:rounded-2xl p-2.5 sm:p-3 px-4 sm:px-6 shadow-2xl flex items-center justify-between gap-3 sm:gap-4 border border-emerald-800/80 pointer-events-auto">
          {/* Left info */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-emerald-800/80 flex items-center justify-center text-white shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-white truncate">
                {currentItems.length} items &nbsp;|&nbsp; ₹{basketTotal}
              </div>
              <div className="text-[10px] text-emerald-200/80 hidden sm:block">
                Free Sunday Doorstep Delivery
              </div>
            </div>
          </div>

          {/* Right action */}
          <button
            type="button"
            onClick={handleReviewBasketClick}
            className="shrink-0 whitespace-nowrap px-4 sm:px-6 py-2.5 rounded-full bg-white hover:bg-emerald-50 text-[#0C4A34] font-black text-xs sm:text-sm transition shadow-md flex items-center gap-1.5 active:scale-95"
          >
            <span>Review Basket</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── 4. SWAP ITEM MODAL (MATCHES REFERENCE BOTTOM-LEFT) ──────────── */}
      {swapModalOpen && currentSwapTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <h3 className="text-base font-black text-slate-900">
                Swap Item
              </h3>
              <button
                type="button"
                onClick={() => setSwapModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Two Columns */}
            <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
              {/* Left Column: Current Item */}
              <div className="sm:col-span-5 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Current Item
                </span>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-3 shadow-2xs">
                  <div className="relative w-28 h-28 mx-auto rounded-xl overflow-hidden bg-slate-50 border border-slate-100 flex items-center justify-center">
                    <Image
                      src={getVegetableImageUrl(currentSwapTarget.image_url, currentSwapTarget.name)}
                      alt={currentSwapTarget.name}
                      fill
                      unoptimized
                      className="object-contain p-2"
                    />
                  </div>

                  <div>
                    <h4 className="text-base font-black text-slate-900">
                      {currentSwapTarget.name}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {currentSwapTarget.quantity ? `${currentSwapTarget.quantity} ${currentSwapTarget.unit || ''}` : currentSwapTarget.unit} | ₹{currentSwapTarget.price}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Column: Choose an alternative */}
              <div className="sm:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Choose an alternative ({filteredAlternatives.length})
                  </span>
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Full Harvest Catalogue
                  </span>
                </div>

                {/* Quick Search */}
                <div className="relative">
                  <input
                    type="text"
                    value={altSearchQuery}
                    onChange={(e) => setAltSearchQuery(e.target.value)}
                    placeholder="Search all vegetables (e.g. Palak, Beans, Chilli)..."
                    className="w-full px-3.5 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700 placeholder:text-slate-400"
                  />
                  {altSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setAltSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="border border-slate-200/90 rounded-2xl divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                  {filteredAlternatives.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No matching vegetables found.
                    </div>
                  ) : (
                    filteredAlternatives.map((alt) => {
                      const isSelected = selectedAltForModal?.id === alt.id;
                      return (
                        <div
                          key={alt.id}
                          onClick={() => setSelectedAltForModal(alt)}
                          className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition ${
                            isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Radio Circle */}
                            <div
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isSelected ? 'border-[#0C4A34] bg-[#0C4A34]' : 'border-slate-300'
                              }`}
                            >
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>

                            {/* Thumbnail */}
                            <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-white border border-slate-100 shrink-0">
                              <Image
                                src={getVegetableImageUrl(alt.image_url, alt.slug || alt.name)}
                                alt={alt.name}
                                fill
                                unoptimized
                                className="object-cover"
                              />
                            </div>

                            <div className="min-w-0">
                              <h5 className="text-xs font-black text-slate-900 truncate">
                                {alt.name}
                              </h5>
                              <p className="text-[11px] text-slate-500">
                                {alt.quantity ? `${alt.quantity} ${alt.unit}` : alt.unit} | ₹{alt.price}
                                {alt.market_price && alt.market_price > alt.price ? (
                                  <span className="text-slate-400 ml-1">Market: ₹{alt.market_price}</span>
                                ) : null}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAltForModal(alt);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                              isSelected
                                ? 'bg-[#0C4A34] text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Replace
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-[#FAF6ED]/50 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSwapModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={!selectedAltForModal}
                onClick={handleConfirmSwap}
                className="px-6 py-2.5 rounded-xl bg-[#0C4A34] hover:bg-[#093928] disabled:opacity-40 text-white font-bold text-xs transition shadow-md active:scale-95"
              >
                Confirm Replacement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. REVIEW BASKET / CART SLIDE-OVER DRAWER ─────────────────────── */}
      <ReviewBasketDrawer
        isOpen={reviewDrawerOpen}
        onClose={() => setReviewDrawerOpen(false)}
      />
    </div>
  );
}
