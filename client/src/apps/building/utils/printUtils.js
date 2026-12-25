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
