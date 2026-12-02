import React, { useEffect, useState } from 'react';
import { billingApi, vehicleServicesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Appointment, Invoice, Payment, PaymentMethod } from '../types';

export const BillingPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [eligibleAppointments, setEligibleAppointments] = useState<Appointment[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [appointmentId, setAppointmentId] = useState('');
  const [laborCost, setLaborCost] = useState('');

  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [invRes, payRes] = await Promise.all([
        billingApi.listInvoices({ limit: 100 }),
        billingApi.listPayments({ limit: 100 }),
      ]);
      setInvoices(invRes.data);
      setPayments(payRes.data);
      if (isManager) {
        const svcRes = await vehicleServicesApi.list({ limit: 100 });
        setEligibleAppointments(
          svcRes.data.filter(
            (a) =>
              !a.invoice &&
              (a.status === 'COMPLETED' ||
                a.serviceProgress === 'COMPLETED' ||
                a.serviceProgress === 'RELEASED'),
          ),
        );
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isManager]);

  const handleGenerateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await billingApi.createInvoice({
        appointmentId: Number(appointmentId),
        laborCost: laborCost ? Number(laborCost) : undefined,
      });
      setAppointmentId('');
      setLaborCost('');
      setMessage('Invoice generated successfully.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const openPaymentModal = (inv: Invoice) => {
    setPayingInvoice(inv);
    setPayAmount(String(inv.outstandingBalance ?? inv.totalAmount));
    setPayMethod('CASH');
    setPayRef('');
    setPayNotes('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setError('');
    setMessage('');
    try {
      await billingApi.recordPayment(payingInvoice.invoiceId, {
        amount: Number(payAmount),
        paymentMethod: payMethod,
        referenceNumber: payRef || undefined,
        notes: payNotes || undefined,
      });
      setMessage(`Payment recorded for Invoice #${payingInvoice.invoiceId}.`);
      setPayingInvoice(null);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleVoid = async (inv: Invoice) => {
    if (!window.confirm(`Void Invoice #${inv.invoiceId}?`)) return;
    setError('');
    try {
      await billingApi.updateInvoice(inv.invoiceId, { paymentStatus: 'VOIDED' });
      setMessage(`Invoice #${inv.invoiceId} voided.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{isManager ? 'Billing & Payments' : 'My Invoices & Payment History'}</h2>
          <p className="page-subtitle">
            View service charges, parts totals, invoice balances, and recorded workshop payments
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {isManager && (
        <div className="card">
          <h3 className="card-title">Generate Invoice for Completed Service</h3>
          <form onSubmit={handleGenerateInvoice}>
            <div className="form-grid">
              <div className="form-group">
                <label>Completed Appointment</label>
                <select
                  required
                  value={appointmentId}
                  onChange={(e) => setAppointmentId(e.target.value)}
                >
                  <option value="">Select completed appointment...</option>
                  {eligibleAppointments.map((a) => (
                    <option key={a.appointmentId} value={a.appointmentId}>
                      #{a.appointmentId} — {a.vehicle?.plateNumber} (
                      {a.serviceNameSnapshot ?? a.serviceType?.serviceName})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Labor Cost (₱, leave blank for base price)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={laborCost}
                  onChange={(e) => setLaborCost(e.target.value)}
                  placeholder="Optional override"
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              Generate Invoice
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Invoices</h3>
        {loading ? (
          <p>Loading invoices...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Appointment / Vehicle</th>
                  <th>Labor</th>
                  <th>Parts</th>
                  <th>Total</th>
                  <th>Balance</th>
                  <th>Status</th>
                  {isManager && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 8 : 7}>No invoices found.</td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.invoiceId}>
                      <td>#{inv.invoiceId}</td>
                      <td>
                        Appt #{inv.appointmentId} —{' '}
                        <strong>{inv.appointment?.vehicle?.plateNumber}</strong>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {inv.appointment?.serviceNameSnapshot ?? inv.appointment?.serviceType?.serviceName}
                        </div>
                      </td>
                      <td>₱{Number(inv.laborCost).toLocaleString()}</td>
                      <td>₱{Number(inv.itemsCost).toLocaleString()}</td>
                      <td>
                        <strong>₱{Number(inv.totalAmount).toLocaleString()}</strong>
                      </td>
                      <td>
                        ₱{Number(inv.outstandingBalance ?? 0).toLocaleString()}
                      </td>
                      <td>
                        <StatusBadge status={inv.paymentStatus} />
                      </td>
                      {isManager && (
                        <td>
                          <div className="actions-row">
                            {(inv.paymentStatus === 'UNPAID' ||
                              inv.paymentStatus === 'PARTIALLY_PAID') && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => openPaymentModal(inv)}
                              >
                                Record Payment
                              </button>
                            )}
                            {inv.paymentStatus === 'UNPAID' && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleVoid(inv)}
                              >
                                Void
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">Payment History</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Payment #</th>
                <th>Invoice</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Reference</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6}>No payments recorded yet.</td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.paymentId}>
                    <td>#{p.paymentId}</td>
                    <td>Invoice #{p.invoiceId}</td>
                    <td><strong>₱{Number(p.amount).toLocaleString()}</strong></td>
                    <td>{p.paymentMethod.replace(/_/g, ' ')}</td>
                    <td>{p.referenceNumber || '—'}</td>
                    <td>{new Date(p.paymentDate).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {payingInvoice && (
        <div className="modal-backdrop" onClick={() => setPayingInvoice(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>
              Record Payment — Invoice #{payingInvoice.invoiceId}
            </h3>
            <p style={{ fontSize: 13, color: '#64748b' }}>
              Outstanding Balance: ₱
              {Number(
                payingInvoice.outstandingBalance ?? payingInvoice.totalAmount,
              ).toLocaleString()}
            </p>
            <form onSubmit={handleRecordPayment}>
              <div className="form-group">
                <label>Amount (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={payingInvoice.outstandingBalance ?? payingInvoice.totalAmount}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="EWALLET">E-Wallet</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label>Reference / Receipt Number</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="OR-2026-0002"
                />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
              <div className="actions-row">
                <button type="submit" className="btn btn-primary">
                  Save Payment
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayingInvoice(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
