export const printElement = (elementOrId, docTitle = 'Print Document') => {
    const printContent = (elementOrId instanceof HTMLElement)
        ? elementOrId
        : (typeof elementOrId === 'string' ? document.getElementById(elementOrId) : null)
          || document.querySelector('.print-area');
    if (!printContent) {
        console.error(`Print element not found.`);
        return;
    }

    // Open a new popup window
    const printWindow = window.open('', '_blank', 'width=900,height=650');
    if (!printWindow) {
        alert("Please allow popups to print.");
        return;
    }

    // Get all styles from the current page to ensure the printed version looks identical
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
        .map(el => el.outerHTML)
        .join('\n');

    // Clone the element to avoid modifying the actual DOM
    const clone = printContent.cloneNode(true);

    // Canvas contents are lost when using innerHTML, so we convert them to images in our clone
    const originalCanvases = printContent.querySelectorAll('canvas');
    const clonedCanvases = clone.querySelectorAll('canvas');
    originalCanvases.forEach((canvas, index) => {
        const img = document.createElement('img');
        try {
            img.src = canvas.toDataURL('image/png');
            img.style.cssText = canvas.style.cssText;
            img.className = canvas.className;
            clonedCanvases[index].parentNode.replaceChild(img, clonedCanvases[index]);
        } catch (e) {
            console.error("Canvas toDataURL failed", e);
        }
    });

    const safeTitle = String(docTitle || 'Print Document').replace(/[<>&"]/g, '');

    // Write the HTML into the new window
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
            <head>
                <title>${safeTitle}</title>
                ${styles}
                <style>
                    :root, body {
                        --erp-canvas: #ffffff !important;
                        --erp-card: #ffffff !important;
                        --erp-card-alt: #f8fafc !important;
                        --erp-text: #0f172a !important;
                        --erp-muted: #475569 !important;
                        --erp-border: #cbd5e1 !important;
                        --erp-accent-dk: #1a3a3f !important;
                        --erp-danger: #dc2626 !important;
                    }
                    /* Force background to be white and remove modal padding for printing */
                    body, html {
                        background: white !important;
                        color: #0f172a !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        min-height: auto !important;
                    }
                    /* Ensure the element takes up the full width */
                    #print-container {
                        width: 100% !important;
                        max-width: 100% !important;
                        padding: 20px !important;
                        box-sizing: border-box !important;
                    }
                    /* Hide anything marked as no-print */
                    .no-print {
                        display: none !important;
                    }
                    /* Show print-only empty filler rows & blocks */
                    .print-only-row {
                        display: table-row !important;
                    }
                    .print-only-block {
                        display: block !important;
                    }
                    .print-only-flex {
                        display: flex !important;
                    }
                    /* Crisp formal invoice grid table on print */
                    .print-invoice-table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        border: 1px solid #64748b !important;
                    }
                    .print-invoice-table th,
                    .print-invoice-table td {
                        border: 1px solid #94a3b8 !important;
                        padding: 8px 10px !important;
                        color: #0f172a !important;
                        vertical-align: middle !important;
                    }
                    .print-invoice-table thead th {
                        background: #e2e8f0 !important;
                        color: #0f172a !important;
                        font-weight: 700 !important;
                        text-transform: uppercase;
                        font-size: 11px !important;
                        letter-spacing: 0.03em;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .print-invoice-wrap {
                        border: none !important;
                        border-radius: 0 !important;
                        overflow: visible !important;
                    }
                    /* Keep Totals / Subtotal / Withholding locked on the right side */
                    .print-summary-row {
                        display: flex !important;
                        flex-wrap: nowrap !important;
                        justify-content: space-between !important;
                        align-items: flex-start !important;
                        gap: 16px !important;
                        page-break-inside: avoid !important;
                    }
                    .print-totals-box {
                        margin-left: auto !important;
                        flex-shrink: 0 !important;
                        width: 270px !important;
                        min-width: 250px !important;
                        border: 1px solid #94a3b8 !important;
                        border-radius: 4px !important;
                        padding: 8px 12px !important;
                        background: #f8fafc !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                </style>
            </head>
            <body>
                <div id="print-container">
                    ${clone.innerHTML}
                </div>
                <script>
                    // Wait for styles and images to load before calling print
                    window.onload = () => {
                        setTimeout(() => {
                            window.print();
                            window.close();
                        }, 500); // Small delay ensures CSS is fully applied
                    };
                </script>
            </body>
        </html>
    `);

    printWindow.document.close();
};


export const saveElementAsPdf = async (filename = 'document.pdf', targetEl = null, orientation = 'p') => {
    const el = targetEl || document.querySelector('.print-area .modal-body-scroll') || document.querySelector('.print-area');
    if (!el) {
        console.error('PDF target element not found.');
        return;
    }

    const hiddenNodes = Array.from(el.querySelectorAll(
        '.no-print, .dt-buttons, .dt-custom-toolbar-slot, .dt-search, .dt-length, .dt-paging, .dt-info, .dataTables_filter, .dataTables_length, .dataTables_paginate, .dataTables_info'
    ));
    const prevDisplays = hiddenNodes.map(n => n.style.display);
    const prevOverflow = el.style.overflowY;
    const prevMaxHeight = el.style.maxHeight;

    try {
        hiddenNodes.forEach(n => { n.style.display = 'none'; });
        el.style.overflowY = 'visible';
        el.style.maxHeight = 'none';

        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
            import('html2canvas'),
            import('jspdf')
        ]);

        const canvas = await html2canvas(el, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#ffffff',
            windowWidth: el.scrollWidth
        });

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF(orientation === 'l' ? 'l' : 'p', 'mm', 'a4');
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const usableWidth = pageWidth - margin * 2;
        const imgHeight = (canvas.height * usableWidth) / canvas.width;

        let heightLeft = imgHeight;
        let position = margin;
        pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
        heightLeft -= (pageHeight - margin * 2);

        while (heightLeft > 0) {
            pdf.addPage();
            position = margin - (imgHeight - heightLeft);
            pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
            heightLeft -= (pageHeight - margin * 2);
        }

        pdf.save(filename);
    } finally {
        hiddenNodes.forEach((n, idx) => { n.style.display = prevDisplays[idx]; });
        el.style.overflowY = prevOverflow;
        el.style.maxHeight = prevMaxHeight;
    }
};
