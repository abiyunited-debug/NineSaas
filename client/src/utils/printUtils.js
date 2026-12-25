export const printElement = (elementId) => {
    const printContent = document.getElementById(elementId) || document.querySelector('.print-area');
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

    // Write the HTML into the new window
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
            <head>
                <title>Print Document</title>
                ${styles}
                <style>
                    /* Force background to be white and remove modal padding for printing */
                    body, html {
                        background: white !important;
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
