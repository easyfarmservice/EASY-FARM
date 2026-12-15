'use client';

import React, { useState, useEffect } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  ShoppingBag,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import { Basket, Product } from '@/types/database';
import {
  BasketPricingSummary,
  formatCurrency,
} from '@/lib/pricing-calculator';
import { StapleBasketItemsEditor } from '@/components/admin/StapleBasketItemsEditor';

export default function AdminBasketsPage() {
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Core Data (Strictly Staple Box + Custom Box)
  const [basketsData, setBasketsData] = useState<Array<{ basket: Basket; pricing: BasketPricingSummary }>>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [selectedBasketId, setSelectedBasketId] = useState<string>('33333333-0000-0000-0000-000000000001');

  const fetchBaskets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/baskets/unified', { cache: 'no-store' });
      const data = await res.json();
      if (data.success && data.baskets?.length > 0) {
        const coreBaskets = data.baskets.filter(
          (b: any) =>
            !b.basket.id.endsWith('2') &&
            !b.basket.id.endsWith('3') &&
            !b.basket.slug?.includes('green') &&
            !b.basket.slug?.includes('special') &&
            !b.basket.slug?.includes('premium')
        );
        setBasketsData(coreBaskets);
        if (Array.isArray(data.products)) {
          setCatalogProducts(data.products);
        }

        const current =
          coreBaskets.find((b: any) => b.basket.id === selectedBasketId) ||
          coreBaskets.find((b: any) => b.basket.id.endsWith('1') || b.basket.slug?.includes('staple')) ||
          coreBaskets[0];
        if (current) {
          setSelectedBasketId(current.basket.id);
        }
      }
    } catch (e: any) {
      console.error('Failed to load baskets:', e);
      setFeedbackMsg({ type: 'error', text: 'Error loading basket data: ' + e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBaskets();
  }, []);

  const currentBasketData = basketsData.find((b) => b.basket.id === selectedBasketId) || basketsData[0];

  const activeBaskets = basketsData.filter((b) => b.basket.active !== false);

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-7xl mx-auto pb-16">
        {/* TOP HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2.5 bg-emerald-800 text-white rounded-2xl shadow-xs">
                <ShoppingBag className="w-5 h-5" />
              </span>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  Basket Pricing &amp; Daily Item Management
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Exactly 2 active boxes are displayed to customers: Staple Box and Custom Box. Manage items, daily prices, and safely archive/unarchive boxes without deleting database records.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={fetchBaskets}
              disabled={loading}
              className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-2xl transition shadow-2xs text-xs font-bold flex items-center gap-2"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-700' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* FEEDBACK BANNER */}
        {feedbackMsg && (
          <div
            className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 shadow-xs ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMsg.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{feedbackMsg.text}</span>
            </div>
            <button onClick={() => setFeedbackMsg(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ACTIVE BASKETS SECTION */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
              Active Customer Boxes (Live on Website):
            </div>
            <span className="text-[11px] text-slate-400 font-semibold">{activeBaskets.length} Active Boxes</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeBaskets.map(({ basket }) => {
              const isSelected = basket.id === selectedBasketId;
              const isCustom = basket.id.endsWith('4') || basket.slug?.includes('custom');
              const items = basket.items || [];
              const bFixed = items.filter((it) => it.is_fixed !== false);
              const bDailyPrice = bFixed.reduce((sum, it) => sum + (Number(it.item_price) || 0), 0) || basket.price;
              const bComparePrice = bFixed.reduce((sum, it) => sum + (Number(it.compare_at_price) || 0), 0) || basket.compare_at_price || Math.round(bDailyPrice * 1.25);
              const bDiscount = Math.max(0, bComparePrice - bDailyPrice);

              return (
                <div
                  key={basket.id}
                  onClick={() => setSelectedBasketId(basket.id)}
                  className={`p-5 rounded-3xl border transition cursor-pointer relative bg-white flex flex-col justify-between ${
                    isSelected
                      ? 'border-emerald-600 ring-2 ring-emerald-600/20 shadow-md'
                      : 'border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                          {isCustom ? 'Customer Custom Box' : `${bFixed.length} Fixed Items`}
                        </span>
                        <span className="px-2 py-0.5 bg-emerald-700 text-white text-[10px] font-bold rounded-md">
                          Live on Store
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isSelected && (
                          <span className="px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded-md">
                            Selected
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="text-xl font-black text-slate-900 mt-2">{basket.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{basket.description}</p>

                    {/* PRICING METRICS */}
                    <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">Daily Box Price</span>
                        <span className="text-xl font-black text-emerald-800">
                          {isCustom ? 'Dynamic' : formatCurrency(bDailyPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">Compare Price</span>
                        <span className="text-sm font-black text-slate-400 line-through">
                          {isCustom ? '—' : formatCurrency(bComparePrice)}
                        </span>
                      </div>
                    </div>

                    {/* SAVINGS BADGE */}
                    <div className="mt-3 bg-emerald-50 rounded-xl p-2.5 flex items-center justify-between text-xs font-bold text-emerald-900 border border-emerald-100">
                      <span>Customer Savings:</span>
                      <span className="font-black text-emerald-700">
                        {isCustom ? 'Based on item weights' : `${formatCurrency(bDiscount)} (${bComparePrice > 0 ? Math.round((bDiscount / bComparePrice) * 100) : 0}% OFF)`}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-bold">
                    <span>{isCustom ? 'Full Catalogue' : `${bFixed.length} Fixed Items`}</span>
                    <span className="text-emerald-800 font-black">Configure &rarr;</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* STAPLE BOX ITEM EDITOR (OR CUSTOM BOX INFO) */}
        {currentBasketData && (currentBasketData.basket.id.endsWith('4') || currentBasketData.basket.slug?.includes('custom')) ? (
          <div className="bg-white rounded-3xl border border-emerald-100 p-6 sm:p-8 shadow-sm space-y-2">
            <h2 className="text-lg font-black text-slate-900">{currentBasketData.basket.name}</h2>
            <p className="text-xs text-slate-600">
              Custom Box lets customers choose their own vegetables (minimum 4 items) directly from your active Products catalog. Manage individual vegetable prices in <strong>Admin &rarr; Products</strong>.
            </p>
          </div>
        ) : (
          <StapleBasketItemsEditor
            basketId="33333333-0000-0000-0000-000000000001"
            externalBasketsData={basketsData.map((b) => ({ basket: b.basket }))}
            externalProducts={catalogProducts}
            onSaved={fetchBaskets}
          />
        )}
      </div>
    </AdminLayout>
  );
}
