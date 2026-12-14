/**
 * Easy Farm Unit Conversion and Basket Pricing Calculation Utility
 * Handles unit normalization (g/kg, ml/l, piece, bunch), item cost calculations,
 * basket gross margins, and side-by-side market reference comparisons.
 */

export interface ItemPricingInput {
  productId?: string;
  productName: string;
  quantity: number;
  unit: string;
  costPricePerUnit: number;
  costUnit?: string;
  sellingPricePerUnit?: number;
  marketPricePerUnit?: number;
  marketUnit?: string;
}

export interface CalculatedItemPricing {
  productName: string;
  quantity: number;
  unit: string;
  // Proportional purchase cost for this net quantity
  itemCost: number;
  costPricePerUnit: number;
  costUnit: string;
  // Proportional selling price for this net quantity
  itemSellingPrice: number;
  // Proportional market reference price for this net quantity
  itemMarketPrice: number;
  // Difference between Easy Farm selling price and market price
  priceDifference: number;
  percentageDifference: number;
  isCheaperThanMarket: boolean;
  savingsRupees: number;
}

export interface BasketPricingSummary {
  itemsCount: number;
  itemsCostTotal: number;
  packingCost: number;
  totalBasketCost: number;
  sellingPrice: number;
  suggestedSellingPrice: number;
  grossProfit: number;
  grossMarginPct: number;
  isMarginHealthy: boolean;
  isBelowCost: boolean;
  totalMarketPrice: number;
  marketSavingsTotal: number;
  marketSavingsPct: number;
  itemsBreakdown: CalculatedItemPricing[];
}

/**
 * Normalizes unit string to standard abbreviation.
 */
export function normalizeUnit(raw: string = ''): string {
  const u = raw.trim().toLowerCase();
  if (['g', 'gram', 'grams', 'gm', 'gms'].includes(u)) return 'g';
  if (['kg', 'kilo', 'kilogram', 'kilograms', 'kgs'].includes(u)) return 'kg';
  if (['ml', 'millilitre', 'milliliter', 'millilitres'].includes(u)) return 'ml';
  if (['l', 'ltr', 'litre', 'liter', 'litres', 'liters'].includes(u)) return 'l';
  if (['bunch', 'bunches', 'kattu'].includes(u)) return 'bunch';
  if (['piece', 'pieces', 'pc', 'pcs', 'unit', 'units'].includes(u)) return 'piece';
  if (['pack', 'packs', 'packet', 'packets'].includes(u)) return 'pack';
  return u || 'kg';
}

/**
 * Computes conversion ratio from item unit to base cost unit.
 * E.g., if item is 500 'g' and cost is per 'kg', returns 0.5.
 */
export function getUnitConversionFactor(itemUnit: string, baseUnit: string): number {
  const uItem = normalizeUnit(itemUnit);
  const uBase = normalizeUnit(baseUnit);

  if (uItem === uBase) return 1;

  // Weight conversions
  if (uItem === 'g' && uBase === 'kg') return 0.001; // 500g / 1000 = 0.5kg
  if (uItem === 'kg' && uBase === 'g') return 1000;

  // Volume conversions
  if (uItem === 'ml' && uBase === 'l') return 0.001;
  if (uItem === 'l' && uBase === 'ml') return 1000;

  // Count/unit based (piece, bunch, pack) default 1:1 if matching type
  return 1;
}

/**
 * Calculates item proportional cost and market comparison for a specific quantity.
 */
export function calculateItemCost(item: ItemPricingInput): CalculatedItemPricing {
  const qty = Number(item.quantity) || 0;
  const costPerUnit = Number(item.costPricePerUnit) || 0;
  const costUnit = item.costUnit || item.unit || 'kg';
  const marketPerUnit = Number(item.marketPricePerUnit) || 0;
  const marketUnit = item.marketUnit || costUnit;
  const sellingPerUnit = Number(item.sellingPricePerUnit) || 0;

  // Conversion factors
  const costFactor = getUnitConversionFactor(item.unit, costUnit);
  const marketFactor = getUnitConversionFactor(item.unit, marketUnit);
  const sellingFactor = getUnitConversionFactor(item.unit, costUnit);

  // Proportional calculations rounded to 2 decimals
  const itemCost = Math.round(qty * costFactor * costPerUnit * 100) / 100;
  const itemSellingPrice =
    sellingPerUnit > 0
      ? Math.round(qty * sellingFactor * sellingPerUnit * 100) / 100
      : itemCost;

  const itemMarketPrice =
    marketPerUnit > 0
      ? Math.round(qty * marketFactor * marketPerUnit * 100) / 100
      : 0;

  // Market comparison
  const priceDiff = itemMarketPrice > 0 ? Math.round((itemSellingPrice - itemMarketPrice) * 100) / 100 : 0;
  const pctDiff =
    itemMarketPrice > 0
      ? Math.round(((itemSellingPrice - itemMarketPrice) / itemMarketPrice) * 1000) / 10
      : 0;

  const isCheaper = itemMarketPrice > 0 && itemSellingPrice < itemMarketPrice;
  const savings = isCheaper ? Math.round((itemMarketPrice - itemSellingPrice) * 100) / 100 : 0;

  return {
    productName: item.productName,
    quantity: qty,
    unit: normalizeUnit(item.unit),
    itemCost,
    costPricePerUnit: costPerUnit,
    costUnit: normalizeUnit(costUnit),
    itemSellingPrice,
    itemMarketPrice,
    priceDifference: priceDiff,
    percentageDifference: pctDiff,
    isCheaperThanMarket: isCheaper,
    savingsRupees: savings,
  };
}

/**
 * Calculates complete basket pricing metrics, gross margin, and market savings.
 */
export function calculateBasketPricing(
  items: ItemPricingInput[],
  currentSellingPrice: number,
  packingCost: number = 20,
  targetMarginPct: number = 25,
  pricingMode: 'auto' | 'automatic' | 'manual' = 'manual'
): BasketPricingSummary {
  const itemsBreakdown = items.map(calculateItemCost);

  const itemsCostTotal = itemsBreakdown.reduce((sum, item) => sum + item.itemCost, 0);
  const totalBasketCost = Math.round((itemsCostTotal + (Number(packingCost) || 0)) * 100) / 100;

  // Suggested selling price based on target gross margin: SellingPrice = Cost / (1 - Margin/100)
  const targetMarginDecimal = Math.min(0.9, Math.max(0.05, targetMarginPct / 100));
  const suggestedSellingPrice =
    totalBasketCost > 0
      ? Math.round(totalBasketCost / (1 - targetMarginDecimal))
      : 250;

  // Final selling price depends on pricing mode
  const effectiveSellingPrice =
    pricingMode === 'auto' || pricingMode === 'automatic'
      ? suggestedSellingPrice
      : Number(currentSellingPrice) || suggestedSellingPrice;

  const grossProfit = Math.round((effectiveSellingPrice - totalBasketCost) * 100) / 100;
  const grossMarginPct =
    effectiveSellingPrice > 0
      ? Math.round(((effectiveSellingPrice - totalBasketCost) / effectiveSellingPrice) * 1000) / 10
      : 0;

  const isBelowCost = effectiveSellingPrice < totalBasketCost;
  const isMarginHealthy = grossMarginPct >= targetMarginPct && !isBelowCost;

  // Market totals
  const totalMarketPrice = Math.round(
    itemsBreakdown.reduce((sum, item) => sum + item.itemMarketPrice, 0) * 100
  ) / 100;

  const marketSavingsTotal =
    totalMarketPrice > effectiveSellingPrice
      ? Math.round((totalMarketPrice - effectiveSellingPrice) * 100) / 100
      : 0;

  const marketSavingsPct =
    totalMarketPrice > 0
      ? Math.round(((totalMarketPrice - effectiveSellingPrice) / totalMarketPrice) * 1000) / 10
      : 0;

  return {
    itemsCount: items.length,
    itemsCostTotal: Math.round(itemsCostTotal * 100) / 100,
    packingCost: Number(packingCost) || 0,
    totalBasketCost,
    sellingPrice: effectiveSellingPrice,
    suggestedSellingPrice,
    grossProfit,
    grossMarginPct,
    isMarginHealthy,
    isBelowCost,
    totalMarketPrice,
    marketSavingsTotal,
    marketSavingsPct,
    itemsBreakdown,
  };
}

/**
 * Converts a quantity and unit into standard base units:
 * - Weight -> grams
 * - Volume -> millilitres
 * - Count -> units/pieces/bunches/packs
 */
export function convertToStandardBase(
  quantity: number | string = 1,
  unit: string = 'kg'
): { amount: number; type: 'weight' | 'count' | 'volume' | 'other' } {
  let qty = typeof quantity === 'string' ? parseFloat(quantity) : Number(quantity);
  let rawU = (unit || '').trim().toLowerCase();

  // If unit contains embedded number e.g. "500g" or "250g" or "2 bunches" or "1 pc"
  const embeddedMatch = rawU.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/);
  if (embeddedMatch) {
    const embeddedQty = parseFloat(embeddedMatch[1]);
    const cleanUnit = embeddedMatch[2];
    qty = (isNaN(qty) || qty === 1) ? embeddedQty : qty * embeddedQty;
    rawU = cleanUnit;
  }

  if (isNaN(qty) || qty <= 0) qty = 1;
  const normU = normalizeUnit(rawU);

  if (normU === 'kg') return { amount: qty * 1000, type: 'weight' };
  if (normU === 'g') return { amount: qty, type: 'weight' };
  if (normU === 'l') return { amount: qty * 1000, type: 'volume' };
  if (normU === 'ml') return { amount: qty, type: 'volume' };
  if (['bunch', 'piece', 'pack'].includes(normU)) return { amount: qty, type: 'count' };

  return { amount: qty, type: 'other' };
}

/**
 * Centrally calculates proportional item price based on master catalogue price,
 * master unit, and basket-specific quantity & unit.
 * E.g.,
 * - Tomato ₹35/1kg at 1kg -> ₹35
 * - Carrot ₹35/500g at 0.5kg -> ₹35
 * - Green chilli ₹25/200g at 0.2kg -> ₹25
 * - Curry leaves ₹15/2 bunches at 2 bunches -> ₹15
 */
export function calculateItemPriceForQuantity(
  centralPrice: number,
  centralUnit: string,
  targetQuantity: number | string,
  targetUnit: string,
  explicitPrice?: number
): number {
  if (explicitPrice !== undefined && explicitPrice !== null && !isNaN(explicitPrice) && explicitPrice > 0) {
    return explicitPrice;
  }
  const basePrice = Number(centralPrice) || 0;
  if (basePrice <= 0) return 0;

  const baseStd = convertToStandardBase(1, centralUnit);
  const targetStd = convertToStandardBase(targetQuantity, targetUnit);

  if (baseStd.type === targetStd.type && baseStd.amount > 0) {
    const ratio = targetStd.amount / baseStd.amount;
    return Math.round(ratio * basePrice);
  }

  // Fallback to unit conversion factor
  const factor = getUnitConversionFactor(targetUnit, centralUnit);
  const rawQty = typeof targetQuantity === 'string' ? parseFloat(targetQuantity) || 1 : Number(targetQuantity) || 1;
  return Math.round(rawQty * factor * basePrice);
}

/**
 * Centrally calculates market reference price based on master catalogue market price.
 * Returns null if market price is missing, undefined, or 0 (so UI displays "Market price unavailable").
 */
export function calculateMarketPriceForQuantity(
  centralMarketPrice: number | null | undefined,
  centralUnit: string,
  targetQuantity: number | string,
  targetUnit: string,
  explicitComparePrice?: number | null
): number | null {
  if (explicitComparePrice !== undefined && explicitComparePrice !== null && !isNaN(explicitComparePrice) && explicitComparePrice > 0) {
    return explicitComparePrice;
  }
  const baseMarket = Number(centralMarketPrice) || 0;
  if (baseMarket <= 0) return null;

  const baseStd = convertToStandardBase(1, centralUnit);
  const targetStd = convertToStandardBase(targetQuantity, targetUnit);

  if (baseStd.type === targetStd.type && baseStd.amount > 0) {
    const ratio = targetStd.amount / baseStd.amount;
    const calculated = Math.round(ratio * baseMarket);
    return calculated > 0 ? calculated : null;
  }

  const factor = getUnitConversionFactor(targetUnit, centralUnit);
  const rawQty = typeof targetQuantity === 'string' ? parseFloat(targetQuantity) || 1 : Number(targetQuantity) || 1;
  const calculated = Math.round(rawQty * factor * baseMarket);
  return calculated > 0 ? calculated : null;
}

export interface NetQuantityOption {
  label: string;
  multiplier: number;
}

/**
 * Returns available Custom Box net quantity tiers based on product's measurement unit.
 */
export function getNetQuantityOptions(unit: string = 'kg'): NetQuantityOption[] {
  const u = (unit || 'kg').toLowerCase().trim();

  if (u.includes('bunch')) {
    return [
      { label: '1 Bunch', multiplier: 1 },
      { label: '2 Bunches', multiplier: 2 },
      { label: '3 Bunches', multiplier: 3 },
      { label: '4 Bunches', multiplier: 4 },
      { label: '5 Bunches', multiplier: 5 },
    ];
  }

  if (u.includes('pcs') || u.includes('piece')) {
    return [
      { label: '1 pc', multiplier: 1 },
      { label: '2 pcs', multiplier: 2 },
      { label: '3 pcs', multiplier: 3 },
      { label: '4 pcs', multiplier: 4 },
      { label: '6 pcs', multiplier: 6 },
    ];
  }

  if (u === 'g' || u === 'gram') {
    return [
      { label: '100 g', multiplier: 0.1 },
      { label: '250 g', multiplier: 0.25 },
      { label: '500 g', multiplier: 0.5 },
      { label: '1 kg', multiplier: 1 },
    ];
  }

  return [
    { label: '250 g', multiplier: 0.25 },
    { label: '500 g', multiplier: 0.5 },
    { label: '1 kg', multiplier: 1 },
    { label: '1.5 kg', multiplier: 1.5 },
    { label: '2 kg', multiplier: 2 },
    { label: '3 kg', multiplier: 3 },
    { label: '5 kg', multiplier: 5 },
  ];
}

export function getDefaultNetQuantityLabel(unit: string = 'kg'): string {
  const u = (unit || 'kg').toLowerCase().trim();
  if (u.includes('bunch')) return '1 Bunch';
  if (u.includes('pcs') || u.includes('piece')) return '1 pc';
  if (u === 'g') return '250 g';
  return '1 kg';
}

export function calculateNetQuantityPrice(basePrice: number, multiplier: number): number {
  return Math.max(1, Math.round(basePrice * multiplier));
}

/**
 * Formats a basket sub-item's quantity and total line price cleanly without duplicating pack count.
 * E.g. `{ quantity: 1, unit: '2 kg', price: 40 }` -> `{ displayQuantity: '2 kg', totalPrice: 40 }`.
 * `{ quantity: 2, unit: '500 g', price: 20 }` -> `{ displayQuantity: '1 kg', totalPrice: 40 }`.
 */
export function formatSubItemDisplay(
  rawQuantity: number | string | undefined,
  rawUnit: string | undefined,
  rawPrice?: number | string
): { displayQuantity: string; totalPrice: number } {
  const unitStr = String(rawUnit || '').trim();
  const qty = Math.max(0, Number(rawQuantity) || 0) || 1;
  const price = Number(rawPrice) || 0;

  const embeddedMatch = unitStr.match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
  if (embeddedMatch) {
    const tierAmount = parseFloat(embeddedMatch[1]);
    const tierUnitLabel = embeddedMatch[2].trim();
    const totalPrice = Math.round(price * qty * 100) / 100;

    if (qty === 1) {
      return { displayQuantity: unitStr, totalPrice };
    }

    const totalAmount = Math.round(tierAmount * qty * 1000) / 1000;
    const normU = tierUnitLabel.toLowerCase();

    if (normU === 'g' || normU === 'gm' || normU === 'gms' || normU === 'gram' || normU === 'grams') {
      if (totalAmount >= 1000 && totalAmount % 250 === 0) {
        return { displayQuantity: `${totalAmount / 1000} kg`, totalPrice };
      }
      return { displayQuantity: `${totalAmount} g`, totalPrice };
    }

    if (normU === 'kg' || normU === 'kgs' || normU === 'kilo') {
      return { displayQuantity: `${totalAmount} kg`, totalPrice };
    }

    if (normU.startsWith('bunch')) {
      return {
        displayQuantity: `${totalAmount} ${totalAmount === 1 ? 'Bunch' : 'Bunches'}`,
        totalPrice,
      };
    }

    if (normU === 'pc' || normU === 'pcs' || normU.startsWith('piece')) {
      return {
        displayQuantity: `${totalAmount} ${totalAmount === 1 ? 'pc' : 'pcs'}`,
        totalPrice,
      };
    }

    if (normU.startsWith('pack')) {
      return {
        displayQuantity: `${totalAmount} ${totalAmount === 1 ? 'pack' : 'packs'}`,
        totalPrice,
      };
    }

    return { displayQuantity: `${totalAmount} ${tierUnitLabel}`.trim(), totalPrice };
  }

  const displayQuantity = `${qty} ${unitStr}`.trim();
  return { displayQuantity, totalPrice: price };
}

/**
 * Format currency in Indian Rupee format (₹)
 */
export function formatCurrency(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) return '₹0';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

/**
 * Calculates the next upcoming Sunday delivery date (YYYY-MM-DD)
 */
export function getNextDeliverySunday(fromDate: Date = new Date()): string {
  const d = new Date(fromDate);
  const day = d.getDay(); // 0 = Sunday
  const daysUntilSunday = day === 0 ? 7 : (7 - day);
  d.setDate(d.getDate() + daysUntilSunday);
  return d.toISOString().split('T')[0];
}

