import type { PaymentReceipt } from "../modules/payments/payment-receipt";
import merchant from "../config/payment-merchant.json";
import { paymentReceiptRows } from "../modules/payments/payment-receipt-summary";

const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
export function paymentReceiptCopy(receipt: PaymentReceipt | null | undefined, email: string) {
  const merchantLines = [`Trgovac: ${receipt?.merchantName ?? merchant.legalName}`, `PIB: ${receipt?.merchantTaxId ?? merchant.taxId}`,
    `Adresa trgovca: ${receipt?.merchantAddress ?? merchant.address}`, `E-mail kupca: ${email}`, "Digitalna dostava: 0 EUR"];
  const rows = receipt ? paymentReceiptRows(receipt) : [];
  const lines = [...rows.map(row => `${row.label}: ${row.value}`), ...merchantLines];
  const table = rows.length ? `<h2 style="margin:0 0 14px;font-size:18px;line-height:1.3">Informacije o naplati</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse">${rows.map(row => `<tr><td valign="top" style="width:44%;padding:8px 12px 8px 0;color:#626878;font-size:12px;line-height:1.6">${escape(row.label)}</td><td valign="top" style="padding:8px 0;text-align:right;overflow-wrap:anywhere;word-break:break-word;font-size:${row.emphasis ? 18 : row.reference ? 11 : 13}px;font-weight:${row.emphasis ? 700 : 600};line-height:1.6;${row.reference ? 'font-family:monospace;' : ''}">${escape(row.value)}</td></tr>`).join("")}</table>` : "";
  return { text: lines.join("\n"), html: `<div style="margin:22px 0;padding:20px;border:1px solid #e3e7ef;border-radius:14px;background:#fafbfd;color:#262b37">${table}<p style="margin:16px 0 0;${rows.length ? 'padding-top:14px;border-top:1px solid #e3e7ef;' : ''}font-size:11px;line-height:1.7;color:#626878">${merchantLines.map(escape).join("<br>")}</p></div>` };
}
