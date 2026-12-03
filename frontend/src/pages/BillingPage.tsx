import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Banknote, Eye, Filter, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { billingApi, inventoryApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { PageNotificationAlert } from '../components/PageNotificationAlert';
import { confirmAction } from '../utils/confirmAction';
import { useAuth } from '../context/AuthContext';
import {
  Invoice,
  InvoicePreview,
  InventoryItem,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from '../types';

type ListFilter = {
  search: string;
  vehicle: string;
  status: PaymentStatus | '';
  dateFrom: string;
  dateTo: string;
  recent: boolean;
};

const EMPTY_FILTER: ListFilter = {
  search: '', vehicle: '', status: '', dateFrom: '', dateTo: '', recent: false,
};

type ExtraItem = { itemId: number | ''; quantity: number };
type ProposedInvoiceItem = { name: string; sku: string; quantity: number; unitPrice: number; lineTotal: number };

const money = (value: number | string | null | undefined) =>
  `₱${Number(value ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const InvoiceExpenseBreakdown: React.FC<{
  invoice: Invoice;
  proposedItems?: ProposedInvoiceItem[];
}> = ({ invoice, proposedItems = [] }) => {
  const serviceParts = invoice.appointment?.appointmentItems ?? [];
  const additionalItems = invoice.additionalItems ?? [];
  const proposedTotal = proposedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const amountPaid = Number(invoice.amountPaid ?? (invoice.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0));
  const total = Number(invoice.totalAmount) + proposedTotal;
  const balance = invoice.paymentStatus === 'VOIDED' ? 0 : Math.max(0, total - amountPaid);

  return <div className="billing-expense-breakdown">
    <h4>Service and Parts</h4>
    <div className="billing-expense-row"><span>Service fee</span><strong>{money(invoice.laborCost)}</strong></div>
    {serviceParts.map((part) => <div className="billing-expense-row billing-expense-detail" key={`${part.appointmentId}-${part.itemId}`}>
      <span>{part.inventoryItem?.itemName ?? `Part #${part.itemId}`}<small>{Number(part.quantityUsed)} × {money(part.unitCostAtUse)}</small></span>
      <strong>{money(Number(part.quantityUsed) * Number(part.unitCostAtUse))}</strong>
    </div>)}
    <div className="billing-expense-row billing-expense-subtotal"><span>Service parts subtotal</span><strong>{money(invoice.itemsCost)}</strong></div>
    <h4>Additional Purchased Items</h4>
    {additionalItems.map((item) => <div className="billing-expense-row billing-expense-detail" key={item.invoiceAdditionalItemId}>
      <span>{item.itemNameSnapshot}<small>{item.skuSnapshot} · {Number(item.quantity)} × {money(item.unitPrice)}</small></span>
      <strong>{money(item.lineTotal)}</strong>
    </div>)}
    {proposedItems.map((item, index) => <div className="billing-expense-row billing-expense-detail" key={`new-${item.sku}-${index}`}>
      <span>{item.name}<small>{item.sku} · {item.quantity} × {money(item.unitPrice)} · pending</small></span>
      <strong>{money(item.lineTotal)}</strong>
    </div>)}
    <div className="billing-expense-row billing-expense-subtotal"><span>Additional items subtotal</span><strong>{money(Number(invoice.additionalItemsCost ?? 0) + proposedTotal)}</strong></div>
    <h4>Invoice Summary</h4>
    <div className="billing-expense-row"><span>Total amount</span><strong>{money(total)}</strong></div>
    <div className="billing-expense-row"><span>Amount paid</span><strong>{money(amountPaid)}</strong></div>
    <div className="billing-expense-row"><span>Remaining balance</span><strong>{money(balance)}</strong></div>
    <div className="billing-expense-row"><span>Payment status</span><strong>{invoice.paymentStatus.replace(/_/g, ' ')}</strong></div>
  </div>;
};

export const BillingPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoiceMeta, setInvoiceMeta] = useState({ page: 1, totalPages: 1 });
  const [paymentMeta, setPaymentMeta] = useState({ page: 1, totalPages: 1 });
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [invoiceFilter, setInvoiceFilter] = useState<ListFilter>(EMPTY_FILTER);
  const [paymentFilter, setPaymentFilter] = useState<ListFilter>(EMPTY_FILTER);
  const [invoicePage, setInvoicePage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [invoiceFiltersOpen, setInvoiceFiltersOpen] = useState(false);
  const [paymentFiltersOpen, setPaymentFiltersOpen] = useState(false);

  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [detailsInvoice, setDetailsInvoice] = useState<Invoice | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [invoiceActionLoading, setInvoiceActionLoading] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editNewItems, setEditNewItems] = useState<ExtraItem[]>([]);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payNotes, setPayNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const filterParams = (filter: ListFilter) => ({
        search: filter.search.trim() || undefined,
        vehicle: filter.vehicle.trim() || undefined,
        paymentStatus: filter.status || undefined,
        dateFrom: filter.dateFrom || undefined,
        dateTo: filter.dateTo || undefined,
        sort: filter.recent ? 'RECENT' as const : undefined,
        page: 1,
        limit: 5,
      });
      const [invRes, payRes] = await Promise.all([
        billingApi.listInvoices({ ...filterParams(invoiceFilter), page: invoicePage }),
        billingApi.listPayments({ ...filterParams(paymentFilter), page: paymentPage }),
      ]);
      setInvoices(invRes.data);
      setPayments(payRes.data);
      setInvoiceMeta({ page: invRes.meta.page, totalPages: invRes.meta.totalPages });
      setPaymentMeta({ page: payRes.meta.page, totalPages: payRes.meta.totalPages });
      if (isManager) {
        const inventoryRes = await inventoryApi.list({ limit: 100 });
        setInventoryItems(inventoryRes.data.filter((item) => item.isActive));
      }
      setError('');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAll(), 180);
    return () => window.clearTimeout(timer);
  }, [isManager, invoiceFilter, paymentFilter, invoicePage, paymentPage]);

  const editNewLines = useMemo(() => editNewItems.flatMap((line) => {
    const item = inventoryItems.find((entry) => entry.itemId === line.itemId);
    if (!item || !line.itemId || !line.quantity) return [];
    return [{ item, quantity: line.quantity, lineTotal: Number(item.unitCost) * line.quantity }];
  }), [editNewItems, inventoryItems]);
  const editProposedItems: ProposedInvoiceItem[] = editNewLines.map(({ item, quantity, lineTotal }) => ({
    name: item.itemName,
    sku: item.sku,
    quantity,
    unitPrice: Number(item.unitCost),
    lineTotal,
  }));
  const hasInvalidExtraItems = editNewItems.some((line) =>
    !line.itemId || !Number.isInteger(line.quantity) || line.quantity < 1,
  ) || [...new Set(editNewItems.map((line) => line.itemId).filter(Boolean))].some((itemId) => {
    const item = inventoryItems.find((entry) => entry.itemId === itemId);
    const requested = editNewItems
      .filter((line) => line.itemId === itemId)
      .reduce((sum, line) => sum + line.quantity, 0);
    return !item || requested > Number(item.quantityInStock);
  });
  const previewExtraLines = preview
    ? preview.additionalItems.map((line) => ({
        name: line.itemNameSnapshot,
        sku: line.skuSnapshot,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
        lineTotal: Number(line.lineTotal),
      }))
    : [];
  const previewExtraTotal = Number(preview?.additionalItemsSubtotal ?? 0);

  const openPreview = async (appointmentId: number) => {
    setPreview(null);
    setError('');
    setPreviewLoading(true);
    try {
      setPreview(await billingApi.previewInvoice(appointmentId));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const openPaymentModal = async (invoice: Invoice) => {
    setInvoiceActionLoading(true);
    setError('');
    try {
      const fullInvoice = await billingApi.getInvoice(invoice.invoiceId);
      setPayingInvoice(fullInvoice);
      setPayAmount(String(fullInvoice.outstandingBalance ?? fullInvoice.totalAmount));
      setPayMethod('CASH');
      setPayNotes('');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setInvoiceActionLoading(false);
    }
  };

  const openInvoiceDetails = async (invoice: Invoice) => {
    setInvoiceActionLoading(true);
    setError('');
    try {
      setDetailsInvoice(await billingApi.getInvoice(invoice.invoiceId));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setInvoiceActionLoading(false);
    }
  };

  const handleRecordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!payingInvoice) return;
    if (!confirmAction(`record this payment for Invoice #${payingInvoice.invoiceId}`)) return;
    setError('');
    setMessage('');
    try {
      const result = await billingApi.recordPayment(payingInvoice.invoiceId, {
        amount: Number(payAmount), paymentMethod: payMethod,
        notes: payNotes || undefined,
      });
      setMessage(`Payment recorded for Invoice #${payingInvoice.invoiceId} · ${result.payment.referenceNumber}.`);
      setPayingInvoice(null);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleVoid = async (invoice: Invoice) => {
    if (!window.confirm(`Void Invoice #${invoice.invoiceId}?`)) return;
    setError('');
    try {
      await billingApi.updateInvoice(invoice.invoiceId, { paymentStatus: 'VOIDED' });
      setMessage(`Invoice #${invoice.invoiceId} voided.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const openEditInvoice = async (invoice: Invoice) => {
    setInvoiceActionLoading(true);
    setError('');
    try {
      const fullInvoice = await billingApi.getInvoice(invoice.invoiceId);
      setEditingInvoice(fullInvoice);
      setEditNewItems([]);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setInvoiceActionLoading(false);
    }
  };

  const handleEditInvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingInvoice) return;
    if (!confirmAction(`save changes to Invoice #${editingInvoice.invoiceId}`)) return;
    setError('');
    setMessage('');
    try {
      await billingApi.updateInvoice(editingInvoice.invoiceId, {
        additionalItems: editNewLines.map(({ item, quantity }) => ({
          itemId: item.itemId,
          quantity,
        })),
      });
      setMessage(`Invoice #${editingInvoice.invoiceId} updated with ${editNewLines.length} additional item line(s).`);
      setEditingInvoice(null);
      setEditNewItems([]);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const setFilterValue = (
    section: 'invoice' | 'payment',
    field: keyof ListFilter,
    value: string | boolean,
  ) => {
    const setter = section === 'invoice' ? setInvoiceFilter : setPaymentFilter;
    const setPage = section === 'invoice' ? setInvoicePage : setPaymentPage;
    setter((current) => ({ ...current, [field]: value }));
    setPage(1);
  };

  const renderControls = (section: 'invoice' | 'payment') => {
    const filter = section === 'invoice' ? invoiceFilter : paymentFilter;
    const opened = section === 'invoice' ? invoiceFiltersOpen : paymentFiltersOpen;
    const setOpened = section === 'invoice' ? setInvoiceFiltersOpen : setPaymentFiltersOpen;
    return <>
      <div className="billing-search-controls">
        <label className="reservation-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={filter.search}
            onChange={(event) => setFilterValue(section, 'search', event.target.value)}
            placeholder={section === 'invoice' ? 'Search invoice, customer, or vehicle' : 'Search transaction, invoice, customer, or vehicle'}
            aria-label={section === 'invoice' ? 'Search invoices' : 'Search payment transactions'}
          />
        </label>
        <button
          type="button"
          className="btn btn-secondary billing-filter-button"
          aria-expanded={opened}
          onClick={() => setOpened(!opened)}
        ><Filter size={16} /> Filter</button>
      </div>
      {opened && <div className="billing-filter-panel">
        <label>Vehicle
          <input value={filter.vehicle} onChange={(event) => setFilterValue(section, 'vehicle', event.target.value)} placeholder="Plate, make, or model" />
        </label>
        <label>Status
          <select value={filter.status} onChange={(event) => setFilterValue(section, 'status', event.target.value)}>
            <option value="">All statuses</option>
            {(['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED'] as PaymentStatus[]).map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
          </select>
        </label>
        <label>From<input type="date" value={filter.dateFrom} onChange={(event) => setFilterValue(section, 'dateFrom', event.target.value)} /></label>
        <label>To<input type="date" value={filter.dateTo} onChange={(event) => setFilterValue(section, 'dateTo', event.target.value)} /></label>
        <label>Date order
          <select value={filter.recent ? 'RECENT' : 'NUMBER'} onChange={(event) => setFilterValue(section, 'recent', event.target.value === 'RECENT')}>
            <option value="NUMBER">By number (ascending)</option>
            <option value="RECENT">Recent to oldest</option>
          </select>
        </label>
        <button type="button" className="btn btn-secondary" onClick={() => {
          (section === 'invoice' ? setInvoiceFilter : setPaymentFilter)(EMPTY_FILTER);
          (section === 'invoice' ? setInvoicePage : setPaymentPage)(1);
        }}>Clear filters</button>
      </div>}
    </>;
  };

  const renderPagination = (section: 'invoice' | 'payment') => {
    const meta = section === 'invoice' ? invoiceMeta : paymentMeta;
    const page = section === 'invoice' ? invoicePage : paymentPage;
    const setPage = section === 'invoice' ? setInvoicePage : setPaymentPage;
    return <div className="billing-pagination">
      <span>Page {meta.page} of {meta.totalPages}</span>
      <div className="actions-row">
        <button className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
        <button className="btn btn-secondary btn-sm" disabled={page >= meta.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div>
    </div>;
  };

  const receiptAppointment = preview?.appointment;

  return <div className="billing-page">
    <div className="page-header"><div>
      <h2>{isManager ? 'Billing & Payments' : 'My Invoices & Payment History'}</h2>
      <p className="page-subtitle">Review service charges, parts totals, invoice balances, and recorded payments.</p>
    </div></div>
    <PageNotificationAlert section="billing" />
    {error && <div className="alert alert-error">{error}</div>}
    {message && <div className="alert alert-success">{message}</div>}

    <div className="card">
      <h3 className="card-title">Invoices</h3>
      {renderControls('invoice')}
      {loading ? <p>Loading invoices…</p> : <div className="table-wrap"><table>
        <thead><tr><th>Invoice No.</th><th>Appointment / Vehicle</th><th>Service Fee</th><th>Service Parts</th><th>Additional Items</th><th>Total</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{invoices.length === 0 ? <tr><td colSpan={9}>No invoices match the current search or filters.</td></tr> : invoices.map((invoice) => <tr key={invoice.invoiceId}>
          <td>#{invoice.invoiceId}</td>
          <td>Appt #{invoice.appointmentId} — <strong>{invoice.appointment?.vehicle?.plateNumber}</strong><div className="billing-subline">{invoice.appointment?.serviceNameSnapshot ?? invoice.appointment?.serviceType?.serviceName}</div></td>
          <td>{money(invoice.laborCost)}</td><td>{money(invoice.itemsCost)}</td><td>{money(invoice.additionalItemsCost)}</td>
          <td><strong>{money(invoice.totalAmount)}</strong></td><td>{money(invoice.outstandingBalance)}</td><td><StatusBadge status={invoice.paymentStatus} /></td>
          <td><div className="actions-row billing-invoice-actions">
            {!isManager && <>
              <button type="button" className="btn btn-secondary btn-sm billing-icon-action" title="View details" aria-label={`View details for invoice ${invoice.invoiceId}`} disabled={invoiceActionLoading} onClick={() => void openInvoiceDetails(invoice)}><Eye size={15} /></button>
              {invoice.paymentStatus === 'UNPAID' && <button type="button" className="btn btn-primary btn-sm billing-icon-action" title="Pay invoice" aria-label={`Pay invoice ${invoice.invoiceId}`} disabled={invoiceActionLoading} onClick={() => void openPaymentModal(invoice)}><Banknote size={16} /></button>}
            </>}
            {isManager && <>
            {invoice.paymentStatus === 'UNPAID' ? <>
              <button type="button" className="btn btn-secondary btn-sm billing-icon-action" title="Edit invoice" aria-label="Edit invoice" disabled={invoiceActionLoading} onClick={() => void openEditInvoice(invoice)}><Pencil size={15} /></button>
              <button type="button" className="btn btn-primary btn-sm billing-icon-action" title="Record payment" aria-label="Record payment" disabled={invoiceActionLoading} onClick={() => void openPaymentModal(invoice)}><Banknote size={16} /></button>
              <button type="button" className="btn btn-danger btn-sm billing-icon-action" title="Void invoice" aria-label="Void invoice" onClick={() => void handleVoid(invoice)}><Ban size={15} /></button>
            </> : invoice.paymentStatus === 'PARTIALLY_PAID' ? <>
              <button type="button" className="btn btn-primary btn-sm billing-icon-action" title="Record payment" aria-label="Record payment" disabled={invoiceActionLoading} onClick={() => void openPaymentModal(invoice)}><Banknote size={16} /></button>
              <button type="button" className="btn btn-secondary btn-sm billing-icon-action" title="View details" aria-label="View details" disabled={previewLoading} onClick={() => void openPreview(invoice.appointmentId)}><Eye size={15} /></button>
            </> : <button type="button" className="btn btn-secondary btn-sm billing-icon-action" title="View details" aria-label="View details" disabled={previewLoading} onClick={() => void openPreview(invoice.appointmentId)}><Eye size={15} /></button>}
            </>}
          </div></td>
        </tr>)}</tbody>
      </table></div>}
      {renderPagination('invoice')}
    </div>

    <div className="card">
      <h3 className="card-title">Payment Transactions</h3>
      {renderControls('payment')}
      {loading ? <p>Loading payment transactions…</p> : <div className="table-wrap"><table>
        <thead><tr><th>Payment Transaction No.</th><th>Invoice</th><th>Customer / Vehicle</th><th>Amount</th><th>Method</th><th>Status</th><th>Reference</th><th>Date</th></tr></thead>
        <tbody>{payments.length === 0 ? <tr><td colSpan={8}>No payment transactions match the current search or filters.</td></tr> : payments.map((payment) => <tr key={payment.paymentId}>
          <td><strong>#{payment.paymentId}</strong></td><td>Invoice #{payment.invoiceId}</td>
          <td>{payment.invoice?.appointment?.customer?.fullName ?? '—'}<div className="billing-subline">{payment.invoice?.appointment?.vehicle?.plateNumber ?? '—'}</div></td>
          <td><strong>{money(payment.amount)}</strong></td><td>{payment.paymentMethod.replace(/_/g, ' ')}</td>
          <td>{payment.invoice?.paymentStatus ? <StatusBadge status={payment.invoice.paymentStatus} /> : '—'}</td>
          <td>{payment.referenceNumber || '—'}</td><td>{new Date(payment.paymentDate).toLocaleString()}</td>
        </tr>)}</tbody>
      </table></div>}
      {renderPagination('payment')}
    </div>

    {preview && receiptAppointment && <div className="modal-backdrop receipt-modal-backdrop" onClick={() => setPreview(null)}>
      <section className="modal-panel receipt-panel" role="dialog" aria-modal="true" aria-labelledby="receipt-title" onClick={(event) => event.stopPropagation()}>
        <div className="receipt-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}><Printer size={15} /> Print</button><button type="button" className="btn btn-secondary btn-sm receipt-close" onClick={() => setPreview(null)} aria-label="Close"><X size={16} /></button></div>
        <header className="receipt-brand"><strong>AUTOPULSE</strong><span>Smart Scheduling and Inventory Monitoring System</span><h2 id="receipt-title">INVOICE / RECEIPT</h2></header>
        <div className="receipt-meta"><span><b>Invoice No.</b>{preview.invoice ? `#${preview.invoice.invoiceId}` : 'Not generated'}</span><span><b>Date</b>{new Date(preview.invoice?.invoiceDate ?? Date.now()).toLocaleDateString()}</span><span><b>Appointment No.</b>#{receiptAppointment.appointmentId}</span></div>
        <section className="receipt-section"><h3>Customer Details</h3><p>{receiptAppointment.customer?.fullName ?? '—'}</p><p>{receiptAppointment.customer?.phoneNumber || '—'} · {receiptAppointment.customer?.email ?? '—'}</p></section>
        <section className="receipt-section"><h3>Vehicle Details</h3><p>{[receiptAppointment.vehicle?.year, receiptAppointment.vehicle?.make, receiptAppointment.vehicle?.model].filter(Boolean).join(' ') || '—'}</p><p>Plate: {receiptAppointment.vehicle?.plateNumber ?? '—'}</p></section>
        <section className="receipt-section"><h3>Service Details</h3><p><strong>{receiptAppointment.serviceNameSnapshot ?? receiptAppointment.serviceType?.serviceName ?? 'Workshop service'}</strong></p><p>{receiptAppointment.serviceDescriptionSnapshot ?? receiptAppointment.serviceType?.description ?? 'Service performed for this appointment.'}</p><div className="receipt-row"><span>Service fee</span><strong>{money(preview.serviceFee)}</strong></div></section>
        <section className="receipt-section"><h3>Parts and Materials Used</h3>
          {(receiptAppointment.appointmentItems ?? []).length === 0 ? <p className="receipt-muted">No service parts recorded.</p> : (receiptAppointment.appointmentItems ?? []).map((line) => <div className="receipt-row receipt-item" key={`${line.appointmentId}-${line.itemId}`}><span>{line.inventoryItem?.itemName ?? `Item #${line.itemId}`}<small>{Number(line.quantityUsed)} × {money(line.unitCostAtUse)}</small></span><strong>{money(Number(line.quantityUsed) * Number(line.unitCostAtUse))}</strong></div>)}
          <div className="receipt-row receipt-subtotal"><span>Parts subtotal</span><strong>{money(preview.partsSubtotal)}</strong></div>
        </section>
        <section className="receipt-section"><h3>Additional Purchased Items</h3>
          {previewExtraLines.length === 0 ? <p className="receipt-muted">No additional items.</p> : previewExtraLines.map((line, index) => <div className="receipt-row receipt-item" key={`${line.sku}-${index}`}><span>{line.name}<small>{line.sku} · {line.quantity} × {money(line.unitPrice)}</small></span><strong>{money(line.lineTotal)}</strong></div>)}
          <div className="receipt-row receipt-subtotal"><span>Additional items subtotal</span><strong>{money(previewExtraTotal)}</strong></div>
        </section>
        <section className="receipt-section receipt-total"><h3>Total Summary</h3>
          <div className="receipt-row"><span>Service fee</span><strong>{money(preview.serviceFee)}</strong></div>
          <div className="receipt-row"><span>Service parts</span><strong>{money(preview.partsSubtotal)}</strong></div>
          <div className="receipt-row"><span>Additional items</span><strong>{money(previewExtraTotal)}</strong></div>
          <div className="receipt-row receipt-grand-total"><span>Total amount</span><strong>{money(Number(preview.serviceFee) + Number(preview.partsSubtotal) + previewExtraTotal)}</strong></div>
          <div className="receipt-row"><span>Amount paid</span><strong>{money(preview.amountPaid)}</strong></div>
          <div className="receipt-row"><span>Remaining balance</span><strong>{money(preview.invoice ? preview.outstandingBalance : Number(preview.serviceFee) + Number(preview.partsSubtotal) + previewExtraTotal)}</strong></div>
          <div className="receipt-row"><span>Payment status</span><strong>{preview.paymentStatus.replace(/_/g, ' ')}</strong></div>
        </section>
        <footer className="receipt-footer">Thank you for choosing AutoPulse.</footer>
      </section>
    </div>}

    {detailsInvoice && <div className="modal-backdrop" onClick={() => setDetailsInvoice(null)}><div className="modal-panel billing-action-modal" role="dialog" aria-modal="true" aria-labelledby="invoice-details-title" onClick={(event) => event.stopPropagation()}>
      <h3 id="invoice-details-title" style={{ marginTop: 0 }}>Invoice #{detailsInvoice.invoiceId} Details</h3>
      <InvoiceExpenseBreakdown invoice={detailsInvoice} />
      {(detailsInvoice.payments ?? []).length > 0 && <section className="receipt-section"><h4>Payment History</h4>
        {(detailsInvoice.payments ?? []).map((payment) => <div className="billing-expense-row billing-expense-detail" key={payment.paymentId}><span>{payment.paymentMethod.replace(/_/g, ' ')} · {new Date(payment.paymentDate).toLocaleDateString()}<small>{payment.referenceNumber || 'No reference'}</small></span><strong>{money(payment.amount)}</strong></div>)}
      </section>}
      <div className="actions-row"><button type="button" className="btn btn-secondary" onClick={() => setDetailsInvoice(null)}>Close</button></div>
    </div></div>}

    {editingInvoice && <div className="modal-backdrop" onClick={() => setEditingInvoice(null)}><div className="modal-panel billing-action-modal" onClick={(event) => event.stopPropagation()}>
      <h3 style={{ marginTop: 0 }}>Edit Invoice #{editingInvoice.invoiceId}</h3>
      <p className="billing-subline">Current expenses are shown as recorded. Add another inventory purchase below if needed.</p>
      <InvoiceExpenseBreakdown invoice={editingInvoice} proposedItems={editProposedItems} />
      <div className="billing-add-items">
        <div className="billing-add-items-heading"><strong>Add purchased items</strong><button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditNewItems((items) => [...items, { itemId: '', quantity: 1 }])}><Plus size={15} /> Add Item</button></div>
        {editNewItems.map((line, index) => {
          const item = inventoryItems.find((entry) => entry.itemId === line.itemId);
          return <div className="billing-add-item-row" key={index}>
            <select required aria-label="Inventory item" value={line.itemId} onChange={(event) => setEditNewItems((items) => items.map((row, rowIndex) => rowIndex === index ? { ...row, itemId: event.target.value ? Number(event.target.value) : '' } : row))}>
              <option value="">Select inventory item</option>
              {inventoryItems.map((entry) => <option key={entry.itemId} value={entry.itemId}>{entry.itemName} · {entry.sku} · stock {Number(entry.quantityInStock)}</option>)}
            </select>
            <input required aria-label="Quantity" type="number" min="1" step="1" max={item ? Number(item.quantityInStock) : undefined} value={line.quantity} onChange={(event) => setEditNewItems((items) => items.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: Number(event.target.value) } : row))} />
            <span>{item ? `${money(item.unitCost)} × ${line.quantity} = ${money(Number(item.unitCost) * line.quantity)}` : 'Current item price will be used'}</span>
            <button type="button" className="btn btn-danger btn-sm" aria-label="Remove item" onClick={() => setEditNewItems((items) => items.filter((_, rowIndex) => rowIndex !== index))}><Trash2 size={15} /></button>
          </div>;
        })}
        {hasInvalidExtraItems && <p className="billing-inline-error">Choose an item and a whole number quantity within available stock.</p>}
      </div>
      <form onSubmit={handleEditInvoice}>
        <div className="actions-row"><button type="submit" className="btn btn-primary" disabled={hasInvalidExtraItems || editNewItems.length === 0}>Save Added Items</button><button type="button" className="btn btn-secondary" onClick={() => { setEditingInvoice(null); setEditNewItems([]); }}>Close</button></div>
      </form>
    </div></div>}

    {payingInvoice && <div className="modal-backdrop" onClick={() => setPayingInvoice(null)}><div className="modal-panel billing-action-modal" onClick={(event) => event.stopPropagation()}>
      <h3 style={{ marginTop: 0 }}>{isManager ? 'Record Payment' : 'Pay Invoice'} — Invoice #{payingInvoice.invoiceId}</h3>
      <InvoiceExpenseBreakdown invoice={payingInvoice} />
      <form onSubmit={handleRecordPayment}>
        <div className="form-group"><label>{isManager ? 'Amount' : 'Full outstanding balance'}</label><input type="number" step="0.01" min={0.01} max={payingInvoice.outstandingBalance ?? payingInvoice.totalAmount} required readOnly={!isManager} value={payAmount} onChange={(event) => setPayAmount(event.target.value)} /></div>
        <div className="form-group"><label>Payment Method</label><select value={payMethod} onChange={(event) => setPayMethod(event.target.value as PaymentMethod)}><option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank Transfer</option><option value="EWALLET">E-Wallet</option><option value="OTHER">Other</option></select></div>
        <p className="billing-subline">An incremental OR reference will be assigned automatically when the payment is saved.</p>
        <div className="form-group"><label>Notes</label><input value={payNotes} onChange={(event) => setPayNotes(event.target.value)} /></div>
        <div className="actions-row"><button type="submit" className="btn btn-primary">{isManager ? 'Save Payment' : 'Pay Invoice'}</button><button type="button" className="btn btn-secondary" onClick={() => setPayingInvoice(null)}>Cancel</button></div>
      </form>
    </div></div>}
  </div>;
};
