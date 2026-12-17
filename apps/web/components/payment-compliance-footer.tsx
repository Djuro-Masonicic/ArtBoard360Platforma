import { FooterPaymentInfo } from "./footer-payment-info";
import styles from "./payment-compliance-footer.module.css";

// Editors/admin use a compact merchant footer instead of the public sitemap.
export function PaymentComplianceFooter() {
  return <footer className={styles.footer} aria-label="Trgovac i sigurnost plaćanja"><div className={styles.inner}><FooterPaymentInfo dark /></div></footer>;
}
