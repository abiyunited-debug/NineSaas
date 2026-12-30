export const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

/**
 * Explicit 0% tax-exempt preservation (fixes `parseFloat(taxAmount) || 15` bug).
 */
export const resolveItemTaxRate = (item, fallback = 15) => {
    if (!item) return fallback;
    const raw = item.taxAmount !== undefined ? item.taxAmount : item.taxPercentage;
    if (raw === null || raw === undefined || raw === '') return fallback;
    const num = Number(raw);
    return Number.isFinite(num) ? num : fallback;
};

export const computeLineTotals = (line) => {
    const qty = Number(line?.Quantity || 0);
    const price = Number(line?.Price || 0);
    const discount = Math.min(100, Math.max(0, Number(line?.Discount || 0)));
    const taxRate = (line?.taxPercentage !== null && line?.taxPercentage !== undefined && line?.taxPercentage !== '')
        ? Number(line.taxPercentage)
        : 0;

    const gross = qty * price;
    const net = round2(gross - gross * (discount / 100));
    const vat = round2(net * (taxRate / 100));
    const total = round2(net + vat);
    return { net, VAT: vat, TotalPrice: total };
};

export const computeRequestTotals = (lines = []) => {
    let SubPric = 0;
    let VAT = 0;
    let TotalPrice = 0;
    for (const line of lines) {
        const c = computeLineTotals(line);
        SubPric = round2(SubPric + c.net);
        VAT = round2(VAT + c.VAT);
        TotalPrice = round2(TotalPrice + c.TotalPrice);
    }
    return { SubPric, VAT, TotalPrice };
};

export const formatETB = (val) =>
    Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
