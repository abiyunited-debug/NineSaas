import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Exact inventorysaasV9 Premium DataTables + Mobile Smart Cards Wrapper:
 * - Uses `.premium-table-container` + `.premium-table` (floating rounded rows, soft uppercase headers)
 * - Auto-stamps `data-label` on every <td> from <th> headers for crisp Mobile 2-Column Smart Cards
 * - Same `dom: 'Blfrtip'` with Copy / CSV / Excel / PDF / Print `.custom-dt-button` toolbar
 * - Optional `toolbarSlot` React node mounted inline right next to Copy / CSV / Excel / PDF / Print
 * - Full Light + Deep Obsidian Dark mode + Mobile `Cards <-> Table` toggle support
 */
const DataTableWrapper = ({
  id,
  dataKey,
  children,
  pageLength = 10,
  order = [],
  exportTitle = 'HRV1_Export',
  bare = false,
  toolbarSlot = null
}) => {
  const tableRef = useRef(null);
  const [toolbarHost, setToolbarHost] = useState(null);

  useEffect(() => {
    const $ = window.$;
    const el = tableRef.current;
    if (!$ || !$.fn || !$.fn.DataTable || !el) return;

    const getHeaders = (tableEl) => {
      const headers = [];
      tableEl.querySelectorAll('thead th').forEach((th) => {
        headers.push((th.textContent || '').trim());
      });
      return headers;
    };

    const stampVisibleRows = (tableEl, headers) => {
      try {
        const rows = tableEl.querySelectorAll('tbody tr');
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].cells;
          for (let c = 0; c < cells.length; c++) {
            if (headers[c] && !cells[c].getAttribute('data-label')) {
              cells[c].setAttribute('data-label', headers[c]);
            }
          }
        }
      } catch (_) {}
    };

    let dt = null;
    const timer = setTimeout(() => {
      try {
        const headers = getHeaders(el);
        if ($.fn.DataTable.isDataTable(el)) {
          $(el).DataTable().destroy();
        }
        dt = $(el).DataTable({
          paging: true,
          searching: true,
          deferRender: true,
          pageLength,
          order,
          destroy: true,
          responsive: false,
          autoWidth: false,
          dom: 'Blfrtip',
          buttons: [
            { extend: 'copy', className: 'custom-dt-button' },
            { extend: 'csv', className: 'custom-dt-button', title: exportTitle },
            { extend: 'excel', className: 'custom-dt-button', title: exportTitle },
            { extend: 'pdf', className: 'custom-dt-button', title: exportTitle, orientation: 'landscape' },
            { extend: 'print', className: 'custom-dt-button' }
          ],
          language: {
            search: 'Search:',
            searchPlaceholder: 'Type to filter...',
            emptyTable: 'No records found.'
          },
          drawCallback: () => {
            stampVisibleRows(el, headers);
          }
        });
        stampVisibleRows(el, headers);

        // Mount optional toolbarSlot inline right next to Copy/CSV/Excel/PDF/Print buttons
        const wrapper = el.closest('.dt-container, .dataTables_wrapper') || el.parentElement;
        if (wrapper) {
          const dtButtons = wrapper.querySelector('.dt-buttons');
          let host = wrapper.querySelector('.dt-custom-toolbar-slot');
          if (!host) {
            host = document.createElement('div');
            host.className = 'dt-custom-toolbar-slot d-inline-flex flex-wrap align-items-center gap-2 ms-2';
            if (dtButtons && dtButtons.parentNode) {
              dtButtons.style.display = 'inline-flex';
              dtButtons.style.flexWrap = 'wrap';
              dtButtons.style.alignItems = 'center';
              dtButtons.parentNode.insertBefore(host, dtButtons.nextSibling);
            } else {
              wrapper.insertBefore(host, wrapper.firstChild);
            }
          }
          setToolbarHost(host);
        }
      } catch (err) {
        console.warn('[DataTableWrapper notice]', err.message);
      }
    }, 45);

    return () => {
      clearTimeout(timer);
      setToolbarHost(null);
      try {
        const wrapper = el.closest('.dt-container, .dataTables_wrapper');
        const oldHost = wrapper?.querySelector('.dt-custom-toolbar-slot');
        if (oldHost) oldHost.remove();
        if (dt && $.fn.DataTable.isDataTable(el)) {
          $(el).DataTable().destroy();
        }
      } catch (_) {}
    };
  }, [dataKey, pageLength, exportTitle]);

  const tableContent = (
    <div className="table-responsive" key={dataKey}>
      {toolbarSlot && !toolbarHost && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2 no-print">{toolbarSlot}</div>
      )}
      {toolbarSlot && toolbarHost && createPortal(toolbarSlot, toolbarHost)}
      <table ref={tableRef} id={id} className="premium-table mb-0" style={{ width: '100%' }}>
        {children}
      </table>
    </div>
  );

  if (bare) {
    return tableContent;
  }

  return (
    <div className="premium-table-container">
      {tableContent}
    </div>
  );
};

export default DataTableWrapper;
