/**
 * Convert numeric amount into English words (with cents & currency)
 * e.g. 1250.75 -> "One Thousand Two Hundred Fifty ETB and 75/100"
 */
export const numberToWords = (num, currency = 'ETB') => {
    if (num === null || num === undefined || isNaN(num) || num === '') return 'Zero';
    const val = Number(num);
    const n = Math.floor(Math.abs(val));
    const cents = Math.round((Math.abs(val) - n) * 100);

    const ones = [
        '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen'
    ];
    const tens = [
        '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
    ];
    const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

    const convertChunk = (val) => {
        let str = '';
        if (val >= 100) {
            str += ones[Math.floor(val / 100)] + ' Hundred ';
            val %= 100;
        }
        if (val >= 20) {
            str += tens[Math.floor(val / 10)] + ' ';
            val %= 10;
        }
        if (val > 0) {
            str += ones[val] + ' ';
        }
        return str.trim();
    };

    let wordParts = [];
    let scaleIdx = 0;
    let temp = n;

    if (temp === 0) {
        wordParts.push('Zero');
    } else {
        while (temp > 0) {
            const chunk = temp % 1000;
            if (chunk > 0) {
                const chunkStr = convertChunk(chunk);
                wordParts.unshift(scales[scaleIdx] ? `${chunkStr} ${scales[scaleIdx]}` : chunkStr);
            }
            temp = Math.floor(temp / 1000);
            scaleIdx++;
        }
    }

    let result = wordParts.join(' ').trim();
    const currStr = currency ? ` ${currency}` : '';
    const centsStr = cents > 0 ? ` and ${String(cents).padStart(2, '0')}/100` : ' and 00/100';

    return `${result}${currStr}${centsStr}`;
};

export default numberToWords;

