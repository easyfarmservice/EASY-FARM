'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle,
  AlertTriangle,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Basket, BasketItem, Product } from '@/types/database';
import {
  calculateItemPriceForQuantity,
  calculateMarketPriceForQuantity,
  formatCurrency,
  normalizeUnit,
} from '@/lib/pricing-calculator';
import { getVegetableImageUrl } from '@/lib/utils/vegetable-images';

interface StapleBasketItemsEditorProps {
  basketId?: string;
  title?: string;
  subtitle?: string;
  onSaved?: () => void;
  externalBasketsData?: Array<{ basket: Basket }>;
  externalProducts?: Product[];
}

const DEFAULT_STAPLE_ID = '33333333-0000-0000-0000-000000000001';
const UNIT_OPTIONS = ['kg', 'g', '1kg', '500g', '250g', '200g', 'bunch', '2 bunches', 'piece', '1 pc', '2 pcs', 'pcs', 'pack'];

export function StapleBasketItemsEditor({
  basketId = DEFAULT_STAPLE_ID,
  title = 'Staple Box Items & Daily Pricing',
  subtitle = 'Add, remove, or swap vegetables in the Staple Box. Daily box price updates automatically from your fixed items.',
  onSaved,
  externalBasketsData,
  externalProducts,
}: StapleBasketItemsEditorProps) {
  const [loading, setLoading] = useState(!externalBasketsData);
  const [saving, setSaving] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(externalProducts || []);
  const [editableItems, setEditableItems] = useState<BasketItem[]>([]);
  const [manualComparePrice, setManualComparePrice] = useState<string>('');
  const [targetBasketId, setTargetBasketId] = useState<string>(basketId);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedPickerIds, setSelectedPickerIds] = useState<string[]>([]);

  const loadFromUnified = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/baskets/unified', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.products)) {
          setCatalogProducts(data.products.filter((p: Product) => p.active !== false));
        }
        const match =
          (data.baskets || []).find(
            (b: any) => b.basket.id === basketId || b.basket.slug?.includes('staple')
          ) || data.baskets?.[0];
        if (match) {
          setTargetBasketId(match.basket.id);
          setEditableItems(JSON.parse(JSON.stringify(match.basket.items || [])));
          setManualComparePrice(String(match.basket.compare_at_price || ''));
        }
      }
    } catch (e: any) {
      setFeedbackMsg({ type: 'error', text: e?.message || 'Failed to load Staple Box items' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalProducts && externalProducts.length > 0) {
      setCatalogProducts(externalProducts.filter((p) => p.active !== false));
    }
  }, [externalProducts]);

  useEffect(() => {
    if (externalBasketsData && externalBasketsData.length > 0) {
      const match =
        externalBasketsData.find(
          (b) => b.basket.id === basketId || b.basket.slug?.includes('staple')
        ) || externalBasketsData[0];
      if (match) {
        setTargetBasketId(match.basket.id);
        setEditableItems(JSON.parse(JSON.stringify(match.basket.items || [])));
        setManualComparePrice(String(match.basket.compare_at_price || ''));
        setLoading(false);
        return;
      }
    }
    loadFromUnified();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketId, externalBasketsData]);

  const sortedProducts = useMemo(
    () => [...catalogProducts].sort((a, b) => a.name.localeCompare(b.name)),
    [catalogProducts]
  );

  const fixedItems = editableItems.filter((it) => it.is_fixed !== false);
  const swapItems = editableItems.filter((it) => it.is_fixed === false);

  const calculatedDailyPrice = fixedItems.reduce((sum, it) => sum + (Number(it.item_price) || 0), 0);
  const calculatedComparePrice = fixedItems.reduce((sum, it) => sum + (Number(it.compare_at_price) || 0), 0);
  const effectiveComparePrice =
    manualComparePrice !== '' && !isNaN(Number(manualComparePrice))
      ? Number(manualComparePrice)
      : calculatedComparePrice;
  const savingsAmount = Math.max(0, effectiveComparePrice - calculatedDailyPrice);
  const savingsPct = effectiveComparePrice > 0 ? Math.round((savingsAmount / effectiveComparePrice) * 100) : 0;

  const handleProductSelect = (index: number, newProductId: string) => {
    const selectedProduct = catalogProducts.find((p) => p.id === newProductId);
    if (!selectedProduct) return;

    setEditableItems((prev) => {
      const updated = [...prev];
      const existing = updated[index];
      const defaultQty =
        selectedProduct.unit?.includes('500') ? 500 :
        selectedProduct.unit?.includes('250') ? 250 :
        selectedProduct.unit?.includes('200') ? 200 : 1;
      const qty = existing?.quantity || defaultQty;
      const unit = selectedProduct.unit || existing?.unit || 'kg';
      const itemPrice = calculateItemPriceForQuantity(selectedProduct.price || 35, selectedProduct.unit || 'kg', qty, unit);
      const comparePrice =
        calculateMarketPriceForQuantity(
          selectedProduct.market_price || Math.round((selectedProduct.price || 35) * 1.25),
          selectedProduct.unit || 'kg',
          qty,
          unit
        ) || Math.round(itemPrice * 1.25);

      updated[index] = {
        ...existing,
        product_id: selectedProduct.id,
        product: selectedProduct,
        quantity: qty,
        unit,
        item_price: itemPrice,
        compare_at_price: comparePrice,
      };
      return updated;
    });
  };

  const handleItemChange = (index: number, field: string, val: any) => {
    setEditableItems((prev) => {
      const updated = [...prev];
      const current = { ...updated[index], [field]: val };
      const prod = current.product as Product | undefined;

      if ((field === 'quantity' || field === 'unit') && prod?.price) {
        const nextQty = field === 'quantity' ? Number(val) || 1 : Number(current.quantity) || 1;
        const nextUnit = field === 'unit' ? String(val) : current.unit || prod.unit || 'kg';
        current.item_price = calculateItemPriceForQuantity(prod.price, prod.unit || 'kg', nextQty, nextUnit);
        current.compare_at_price =
          calculateMarketPriceForQuantity(
            prod.market_price || Math.round(prod.price * 1.25),
            prod.unit || 'kg',
            nextQty,
            nextUnit
          ) || Math.round(current.item_price * 1.25);
      }

      updated[index] = current;
      return updated;
    });
  };

  const handleToggleFixed = (index: number) => {
    setEditableItems((prev) => {
      const updated = [...prev];
      const target = { ...updated[index] };
      const currentlyFixed = target.is_fixed !== false;
      if (currentlyFixed && updated.filter((it) => it.is_fixed !== false).length <= 1) {
        setFeedbackMsg({ type: 'error', text: 'At least 1 fixed item must remain in the Staple Box.' });
        return prev;
      }
      target.is_fixed = !currentlyFixed;
      target.is_default = !currentlyFixed;
      updated[index] = target;
      return updated;
    });
  };

  const createBasketRowFromProduct = (prod: Product, sortOrder: number): BasketItem => {
    const rawUnit = prod.unit || 'kg';
    const qtyMatch = rawUnit.match(/^(\d+(?:\.\d+)?)/);
    const defaultQty = qtyMatch ? Number(qtyMatch[1]) : 1;
    const cleanUnit = normalizeUnit(rawUnit.replace(/^[\d.\s]+/, '') || rawUnit);
    const itemPrice = calculateItemPriceForQuantity(prod.price || 35, rawUnit, defaultQty, cleanUnit);
    const comparePrice =
      calculateMarketPriceForQuantity(
        prod.market_price || Math.round((prod.price || 35) * 1.25),
        rawUnit,
        defaultQty,
        cleanUnit
      ) || Math.round(itemPrice * 1.25);
    return {
      id: `new-item-${prod.id}-${Date.now()}-${sortOrder}`,
      basket_id: targetBasketId,
      product_id: prod.id,
      product: prod,
      quantity: defaultQty,
      unit: cleanUnit,
      item_price: itemPrice,
      compare_at_price: comparePrice,
      is_fixed: true,
      is_default: true,
      sort_order: sortOrder,
    };
  };

  const handleOpenPicker = () => {
    setPickerSearch('');
    setSelectedPickerIds([]);
    setPickerOpen(true);
  };

  const handleTogglePickerProduct = (productId: string) => {
    setSelectedPickerIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleAddSelectedFromPicker = () => {
    if (selectedPickerIds.length === 0) return;
    setEditableItems((prev) => {
      const next = [...prev];
      selectedPickerIds.forEach((pid) => {
        const prod = sortedProducts.find((p) => p.id === pid);
        if (prod && !next.some((item) => item.product_id === prod.id)) {
          next.push(createBasketRowFromProduct(prod, next.length + 1));
        }
      });
      return next;
    });
    setPickerOpen(false);
    setSelectedPickerIds([]);
  };

  const handleQuickAddSingle = (prod: Product) => {
    setEditableItems((prev) => {
      if (prev.some((item) => item.product_id === prod.id)) return prev;
      return [...prev, createBasketRowFromProduct(prod, prev.length + 1)];
    });
  };

  const filteredPickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return sortedProducts;
    return sortedProducts.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.slug || '').toLowerCase().includes(q)
    );
  }, [sortedProducts, pickerSearch]);

  const handleRemoveItem = (index: number) => {
    const target = editableItems[index];
    const isFixed = target?.is_fixed !== false;
    if (isFixed && fixedItems.length <= 1) {
      setFeedbackMsg({ type: 'error', text: 'Staple Box must have at least 1 fixed item.' });
      return;
    }
    setEditableItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (fixedItems.length === 0) {
      setFeedbackMsg({ type: 'error', text: 'Please keep at least 1 fixed item in the Staple Box.' });
      return;
    }

    setSaving(true);
    setFeedbackMsg(null);

    try {
      const itemsRes = await fetch('/api/admin/baskets/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basketId: targetBasketId,
          items: editableItems.map((it, idx) => ({
            product_id: it.product_id,
            quantity: Number(it.quantity) || 1,
            unit: it.unit || 'kg',
            item_price: Number(it.item_price) || 0,
            compare_at_price: Number(it.compare_at_price) || 0,
            sort_order: idx + 1,
            is_fixed: it.is_fixed !== false,
            is_default: it.is_fixed !== false,
          })),
        }),
      });

      const itemsData = await itemsRes.json();
      if (!itemsRes.ok || !itemsData.success) {
        throw new Error(itemsData.error || 'Failed to save Staple Box items');
      }

      const basketRes = await fetch('/api/admin/baskets/unified', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basketId: targetBasketId,
          price: calculatedDailyPrice,
          compare_at_price: effectiveComparePrice,
          items_count: fixedItems.length,
          max_swaps: 3,
        }),
      });

      const basketData = await basketRes.json();
      if (!basketRes.ok || !basketData.success) {
        throw new Error(basketData.error || 'Failed to update Staple Box price');
      }

      setFeedbackMsg({
        type: 'success',
        text: `Staple Box updated (${fixedItems.length} fixed items, ₹${calculatedDailyPrice}) and synced live!`,
      });
      if (onSaved) {
        onSaved();
      } else {
        await loadFromUnified();
      }
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Error saving Staple Box items' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-2 shadow-sm">
        <RefreshCw className="w-5 h-5 text-emerald-700 animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-semibold">Loading Staple Box items...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-emerald-100 p-5 sm:p-8 shadow-md space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-slate-100">
        <div>
          <span className="text-xs font-black text-emerald-800 uppercase tracking-wider">
            Staple Box Item Management
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">{title}</h2>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 min-w-[145px]">
            <span className="text-[10px] font-black text-emerald-800 uppercase block">Box Price</span>
            <span className="text-2xl font-black text-emerald-950 block mt-0.5">
              {formatCurrency(calculatedDailyPrice)}
            </span>
            <span className="text-[10px] text-emerald-700 font-semibold">
              {fixedItems.length} fixed items
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 min-w-[155px]">
            <span className="text-[10px] font-black text-slate-500 uppercase block">Compare MRP</span>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-xl font-black text-slate-700">₹</span>
              <input
                type="number"
                value={manualComparePrice}
                placeholder={String(calculatedComparePrice)}
                onChange={(e) => setManualComparePrice(e.target.value)}
                className="w-20 text-xl font-black text-slate-700 bg-transparent border-b border-slate-300 focus:outline-emerald-600"
              />
            </div>
            <span className="text-[10px] text-slate-400 font-semibold">
              Saves {formatCurrency(savingsAmount)} ({savingsPct}%)
            </span>
          </div>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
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
          <button type="button" onClick={() => setFeedbackMsg(null)} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-3 py-1 rounded-xl font-black bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>{fixedItems.length} Fixed Items</span>
          </span>
          <span className="px-3 py-1 rounded-xl font-black bg-purple-100 text-purple-900 border border-purple-300 flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>{swapItems.length} Swap Options</span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenPicker}
          className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add More Veggies</span>
        </button>
      </div>

      <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-500 font-black uppercase tracking-wider">
                <th className="p-3 w-10 text-center">#</th>
                <th className="p-3 min-w-[200px]">Vegetable (Select to Change)</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Item Price (₹)</th>
                <th className="p-3">Compare (₹)</th>
                <th className="p-3">Role</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {editableItems.map((item, idx) => {
                const isFixed = item.is_fixed !== false;
                const unitList = item.unit && !UNIT_OPTIONS.includes(item.unit)
                  ? [item.unit, ...UNIT_OPTIONS]
                  : UNIT_OPTIONS;

                return (
                  <tr
                    key={`${item.product_id}-${idx}`}
                    className={isFixed ? 'bg-emerald-50/30 hover:bg-emerald-50/60' : 'bg-white hover:bg-slate-50'}
                  >
                    <td className="p-3 text-center font-black text-slate-400">{idx + 1}</td>

                    <td className="p-3">
                      <select
                        value={item.product_id}
                        onChange={(e) => handleProductSelect(idx, e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:outline-emerald-600"
                      >
                        {!(sortedProducts.some((p) => p.id === item.product_id)) && (
                          <option value={item.product_id}>
                            {(item.product as any)?.name || 'Selected Item'}
                          </option>
                        )}
                        {sortedProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (₹{p.price}/{p.unit})
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-3">
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', Number(e.target.value))}
                        className="w-16 px-2 py-1.5 bg-white border border-slate-200 rounded-xl font-black text-slate-800 text-xs focus:outline-emerald-600"
                      />
                    </td>

                    <td className="p-3">
                      <select
                        value={item.unit}
                        onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                        className="px-2 py-1.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:outline-emerald-600"
                      >
                        {unitList.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <span className="font-black text-emerald-800">₹</span>
                        <input
                          type="number"
                          value={item.item_price ?? 35}
                          onChange={(e) => handleItemChange(idx, 'item_price', Number(e.target.value))}
                          className="w-18 px-2 py-1.5 bg-white border border-emerald-300 rounded-xl font-black text-emerald-900 text-xs focus:outline-emerald-600"
                        />
                      </div>
                    </td>

                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-slate-400">₹</span>
                        <input
                          type="number"
                          value={item.compare_at_price ?? 45}
                          onChange={(e) => handleItemChange(idx, 'compare_at_price', Number(e.target.value))}
                          className="w-18 px-2 py-1.5 bg-white border border-slate-200 rounded-xl font-black text-slate-700 text-xs focus:outline-emerald-600"
                        />
                      </div>
                    </td>

                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => handleToggleFixed(idx)}
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-black border cursor-pointer ${
                          isFixed
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : 'bg-purple-100 text-purple-900 border-purple-300'
                        }`}
                        title="Click to switch between Fixed and Swap option"
                      >
                        {isFixed ? 'FIXED' : 'SWAP'}
                      </button>
                    </td>

                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition cursor-pointer"
                        title="Remove item from Staple Box"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="p-4 sm:p-5 bg-emerald-950 text-white rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] text-emerald-300 font-bold uppercase tracking-wider block">
            Formula Summary ({fixedItems.length} Fixed Items)
          </span>
          <p className="text-sm font-semibold mt-1 text-emerald-100">
            {fixedItems.map((it) => `₹${it.item_price || 0}`).join(' + ')} ={' '}
            <strong className="text-white text-base font-black">₹{calculatedDailyPrice}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-black text-xs rounded-xl transition shadow-md flex items-center justify-center gap-2 shrink-0 min-h-[44px] cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Staple Box Items & Price'}</span>
        </button>
      </div>

      {/* ALL VEGGIES PICKER MODAL */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Add Vegetables to Staple Box ({sortedProducts.length} Available)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select one or more vegetables below, then add them to your Staple Box list.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 bg-slate-50 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search all vegetables (e.g. Tomato, Onion, Beans, Palak)..."
                  className="w-full pl-9 pr-8 py-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {pickerSearch && (
                  <button
                    type="button"
                    onClick={() => setPickerSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredPickerProducts.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs text-slate-400">
                  No vegetables matched your search.
                </div>
              ) : (
                filteredPickerProducts.map((p) => {
                  const alreadyAdded = editableItems.some((item) => item.product_id === p.id);
                  const isSelected = selectedPickerIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      onClick={() => !alreadyAdded && handleTogglePickerProduct(p.id)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition ${
                        alreadyAdded
                          ? 'bg-slate-50 border-slate-200 opacity-65 cursor-default'
                          : isSelected
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-emerald-300 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getVegetableImageUrl(p.image_url, p.slug || p.name)}
                          alt={p.name}
                          className="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 truncate">{p.name}</p>
                          <p className="text-[11px] font-semibold text-emerald-800">
                            ₹{p.price} / {p.unit}
                          </p>
                        </div>
                      </div>

                      {alreadyAdded ? (
                        <span className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0">
                          In Box
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickAddSingle(p);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-black cursor-pointer"
                          >
                            + Add
                          </button>
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                              isSelected
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs font-bold text-slate-600">
                {selectedPickerIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={selectedPickerIds.length === 0}
                  onClick={handleAddSelectedFromPicker}
                  className="px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-40 text-white text-xs font-black shadow-sm cursor-pointer"
                >
                  Add Selected ({selectedPickerIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
