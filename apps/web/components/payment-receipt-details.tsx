import type { PaymentReceipt } from "@/lib/payment-context";
import { paymentReceiptRows } from "../../api/src/modules/payments/payment-receipt-summary";
import styles from "./payment-receipt-details.module.css";

export function PaymentReceiptDetails({ receipt }: { receipt: PaymentReceipt }) {
  return <section className={styles.receipt} aria-label="Potvrda transakcije" data-payment-receipt="">
    <div className={styles.header}><h3>Informacije o naplati</h3>{receipt.sandbox && <span className={styles.badge}>Testna uplata</span>}</div>
    <dl className={styles.rows}>
      {paymentReceiptRows(receipt).map(row => <div className={styles.row} key={row.label}>
        <dt>{row.label}</dt><dd data-emphasis={row.emphasis || undefined} data-reference={row.reference || undefined}>{row.value}</dd>
      </div>)}
    </dl>
    <div className={styles.merchant}><strong>{receipt.merchantName}</strong><br />PIB {receipt.merchantTaxId} · {receipt.merchantAddress}</div>
  </section>;
}
