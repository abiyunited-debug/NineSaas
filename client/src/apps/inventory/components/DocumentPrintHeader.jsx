import React from 'react';

/**
 * Shared Formal Print Header for all Nine Inventory documents
 * (Sales Invoice, Sales Order, Proforma, Purchase Voucher, Delivery Waybill).
 *
 * When `settings.document_header` is uploaded, the image occupies the entire header
 * width and replaces the text company name / address / phone / TIN block.
 */
const DocumentPrintHeader = ({
    settings = {},
    title = 'DOCUMENT',
    docId = '',
    subtitle = '',
    printOnly = false
}) => {
    const hasBanner = Boolean(settings?.document_header);

    return (
        <div
            className={printOnly ? 'print-only-block' : undefined}
            style={{
                marginBottom: 16,
                borderBottom: '2px solid #1a3a3f',
                paddingBottom: 10
            }}
        >
            {hasBanner ? (
                <>
                    <div style={{ width: '100%', marginBottom: 8 }}>
                        <img
                            src={settings.document_header}
                            alt="Document Header"
                            style={{
                                width: '100%',
                                maxHeight: 150,
                                objectFit: 'contain',
                                display: 'block'
                            }}
                        />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                        <div style={{ fontSize: 16, fontWeight: 800, color: '#1a3a3f', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                            {title}
                        </div>
                        <div style={{ textAlign: 'right', fontSize: 12, color: '#334155' }} className="tabular-nums">
                            {docId && <strong style={{ color: '#0f172a', marginRight: subtitle ? 8 : 0 }}>{docId}</strong>}
                            {subtitle && <span>{subtitle}</span>}
                        </div>
                    </div>
                </>
            ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                    <div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                            {settings.companyName || 'Nine Inventory'}
                        </div>
                        {settings.address && <div style={{ fontSize: 12, color: '#475569' }}>{settings.address}</div>}
                        {(settings.phone || settings.email || settings.website) && (
                            <div style={{ fontSize: 12, color: '#475569' }}>
                                {[settings.phone, settings.email, settings.website].filter(Boolean).join(' · ')}
                            </div>
                        )}
                        {settings.tin && <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>TIN: {settings.tin}</div>}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 17, fontWeight: 800, color: '#1a3a3f', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                            {title}
                        </div>
                        {docId && <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }} className="tabular-nums">{docId}</div>}
                        {subtitle && <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }} className="tabular-nums">{subtitle}</div>}
                    </div>
                </div>
            )}
        </div>
    );
};

export default DocumentPrintHeader;
