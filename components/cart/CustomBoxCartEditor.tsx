'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Plus, Minus, Trash2, Search, AlertTriangle, ChevronUp, SlidersHorizontal } from 'lucide-react';
import { Basket } from '@/types/database';
import { getVegetableImageUrl } from '@/lib/utils/vegetable-images';
import {
  formatSubItemDisplay,
  getNetQuantityOptions,
  getDefaultNetQuantityLabel,
  calculateNetQuantityPrice,
} from '@/lib/pricing-calculator';

export const MIN_CUSTOM_BOX_VEGGIES = 4;

interface CatalogProduct {
  id: string;
  name: string;
  slug?: string;
  price: number;
  unit: string;
  market_price?: number;
  image_url?: string;
}

interface CustomBoxCartEditorProps {
  basket: Basket;
  boxQuantity: number;
  customizedItems: any[];
  onUpdateBox: (updatedBasket: Basket, updatedItems: any[], boxQty: number) => void;
  onRemoveBox: (basketId: string) => void;
  onNavigateBuilder?: () => void;
  compact?: boolean;
}

function computeCustomBoxTotal(subItems: any[]): number {
  return subItems.reduce((sum, it) => {
    const { totalPrice } = formatSubItemDisplay(it.quantity, it.unit, it.price);
    return sum + totalPrice;
  }, 0);
}

/**
 * Allows customers to increment/decrement quantities, delete vegetables,
 * and add more harvest items to a Custom Box directly inside the Cart,
 * while reminding them that Custom Box requires at least 4 vegetables.
 */
export function CustomBoxCartEditor({
  basket,
  boxQuantity,
  customizedItems,
  onUpdateBox,
  onRemoveBox,
  onNavigateBuilder,
  compact = false,
}: CustomBoxCartEditorProps) {
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNetLabels, setSelectedNetLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!showAddPicker || catalogProducts.length > 0) return;
    let mounted = true;
    setLoadingProducts(true);
    fetch('/api/products')
      .then((res) => res.json())
      .then((data) => {
        if (mounted && data?.success && Array.isArray(data.products)) {
          setCatalogProducts(data.products);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingProducts(false);
      });
    return () => {
      mounted = false;
    };
  }, [showAddPicker, catalogProducts.length]);

  const itemCount = customizedItems.length;
  const missingCount = Math.max(0, MIN_CUSTOM_BOX_VEGGIES - itemCount);

  const syncUpdatedItems = (nextItems: any[]) => {
    if (nextItems.length === 0) {
      onRemoveBox(basket.id);
      return;
    }
    const newPrice = computeCustomBoxTotal(nextItems);
    onUpdateBox({ ...basket, price: newPrice }, nextItems, boxQuantity);
  };

  const handleAdjustPackCount = (idx: number, delta: number) => {
    const target = customizedItems[idx];
    if (!target) return;
    const currentPacks = Math.max(1, Number(target.quantity) || 1);
    const nextPacks = currentPacks + delta;
    if (nextPacks <= 0) {
      const filtered = customizedItems.filter((_, i) => i !== idx);
      syncUpdatedItems(filtered);
      return;
    }
    const nextItems = customizedItems.map((it, i) =>
      i === idx ? { ...it, quantity: nextPacks } : it
    );
    syncUpdatedItems(nextItems);
  };

  const handleDeleteSubItem = (idx: number) => {
    const filtered = customizedItems.filter((_, i) => i !== idx);
    syncUpdatedItems(filtered);
  };

  const handleAddProductFromCart = (prod: CatalogProduct) => {
    const netLabel = selectedNetLabels[prod.id] || getDefaultNetQuantityLabel(prod.unit);
    const options = getNetQuantityOptions(prod.unit);
    const opt = options.find((o) => o.label === netLabel) || options[0];
    const unitPrice = calculateNetQuantityPrice(prod.price, opt.multiplier);

    const existingIdx = customizedItems.findIndex(
      (it) =>
        (it.productId && it.productId === prod.id) ||
        String(it.productName || it.name || '').toLowerCase() === prod.name.toLowerCase()
    );

    if (existingIdx >= 0) {
      const existing = customizedItems[existingIdx];
      // If customer selected the same net tier, increment pack count; otherwise switch tier cleanly
      const nextItems = customizedItems.map((it, i) =>
        i === existingIdx
          ? String(existing.unit || '').trim() === netLabel
            ? { ...it, quantity: (Number(it.quantity) || 1) + 1 }
            : { ...it, quantity: 1, unit: netLabel, price: unitPrice }
          : it
      );
      syncUpdatedItems(nextItems);
      return;
    }

    const newSubItem = {
      productId: prod.id,
      productName: prod.name,
      quantity: 1,
      unit: netLabel,
      price: unitPrice,
      compare_at_price: prod.market_price
        ? Math.round(prod.market_price * opt.multiplier)
        : undefined,
      image_url: getVegetableImageUrl(prod.image_url, prod.slug || prod.name),
    };
    syncUpdatedItems([...customizedItems, newSubItem]);
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogProducts.filter(
      (p) => !q || p.name.toLowerCase().includes(q)
    );
  }, [catalogProducts, searchQuery]);

  return (
    <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
      {/* Header + Min 4 veggies badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {compact ? `Vegetables Included (${itemCount})` : `Selected Vegetables (${itemCount})`}
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              missingCount > 0
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            Min. {MIN_CUSTOM_BOX_VEGGIES} veggies
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddPicker((prev) => !prev)}
            className="text-[11px] font-black text-white bg-emerald-800 hover:bg-emerald-900 px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer shadow-2xs"
          >
            {showAddPicker ? (
              <>
                <ChevronUp className="w-3 h-3" />
                <span>Done Adding</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>Add More Veggies</span>
              </>
            )}
          </button>

          <Link
            href="/select-vegetables#customize"
            onClick={onNavigateBuilder}
            className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-emerald-50 transition"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Builder</span>
          </Link>
        </div>
      </div>

      {/* Min 4 reminder notice when fewer than 4 vegetables remain */}
      {missingCount > 0 && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Add {missingCount} more {missingCount === 1 ? 'vegetable' : 'vegetables'} (minimum {MIN_CUSTOM_BOX_VEGGIES} veggies required in Custom Box).
            </span>
          </div>
          {!showAddPicker && (
            <button
              type="button"
              onClick={() => setShowAddPicker(true)}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer"
            >
              + Add
            </button>
          )}
        </div>
      )}

      {/* Existing Custom Box Vegetable Rows with -, + and Delete controls */}
      <div
        className={
          compact
            ? 'max-h-56 overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-100'
            : 'grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto pr-1'
        }
      >
        {customizedItems.map((it: any, cIdx: number) => {
          const { displayQuantity: displayQty, totalPrice: itemPrice } = formatSubItemDisplay(
            it.quantity,
            it.unit,
            it.price
          );

          return (
            <div
              key={it.productId || `${it.productName}-${cIdx}`}
              className={
                compact
                  ? 'flex items-center justify-between gap-2 text-xs py-1.5 text-slate-700'
                  : 'flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs'
              }
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-white shrink-0 border border-slate-200/70">
                  <Image
                    src={getVegetableImageUrl(it.image_url, it.productName)}
                    alt={it.productName || 'Vegetable'}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 truncate">{it.productName || 'Vegetable'}</p>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {displayQty && (
                      <span className="text-emerald-800 font-bold">({displayQty})</span>
                    )}
                    <span className="font-bold text-slate-800">• ₹{itemPrice}</span>
                  </div>
                </div>
              </div>

              {/* Controls: Pack - / + and Delete */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleAdjustPackCount(cIdx, -1)}
                    className="p-1.5 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                    aria-label={`Decrease ${it.productName}`}
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="px-1.5 font-bold text-[11px] text-slate-900 min-w-[18px] text-center">
                    {Math.max(1, Number(it.quantity) || 1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAdjustPackCount(cIdx, 1)}
                    className="p-1.5 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                    aria-label={`Increase ${it.productName}`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteSubItem(cIdx)}
                  className="p-1.5 rounded-lg bg-rose-50/70 text-rose-600 hover:bg-rose-100 hover:text-rose-700 transition cursor-pointer"
                  aria-label={`Delete ${it.productName} from Custom Box`}
                  title="Delete veggie"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline "Add More Vegetables" Quick Picker (inside Cart for Custom Box) */}
      {showAddPicker && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vegetables to add to Custom Box..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {loadingProducts ? (
            <div className="py-4 text-center text-xs text-slate-500 font-medium">
              Loading fresh harvest items...
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-500">
              No matching vegetables found.
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {filteredCatalog.map((prod) => {
                const netOptions = getNetQuantityOptions(prod.unit);
                const selectedLabel = selectedNetLabels[prod.id] || getDefaultNetQuantityLabel(prod.unit);
                const selectedOpt = netOptions.find((o) => o.label === selectedLabel) || netOptions[0];
                const tierPrice = calculateNetQuantityPrice(prod.price, selectedOpt.multiplier);
                const inBox = customizedItems.find((it) => it.productId === prod.id);

                return (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200/80 rounded-xl p-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-slate-50 border border-slate-100 shrink-0">
                        <Image
                          src={getVegetableImageUrl(prod.image_url, prod.slug || prod.name)}
                          alt={prod.name}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 truncate">{prod.name}</p>
                        <select
                          value={selectedLabel}
                          onChange={(e) =>
                            setSelectedNetLabels((prev) => ({ ...prev, [prod.id]: e.target.value }))
                          }
                          className="mt-0.5 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-0.5 focus:outline-none"
                        >
                          {netOptions.map((opt) => (
                            <option key={opt.label} value={opt.label}>
                              {opt.label} — ₹{calculateNetQuantityPrice(prod.price, opt.multiplier)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddProductFromCart(prod)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] shrink-0 transition cursor-pointer flex items-center gap-1 ${
                        inBox
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                          : 'bg-emerald-800 text-white hover:bg-emerald-900'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{inBox ? 'Add More' : `Add ₹${tierPrice}`}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
