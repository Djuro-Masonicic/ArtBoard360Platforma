import { paymentMerchant } from "@/lib/payment-merchant";
import { PaymentBranding } from "./payment-branding";
import styles from "./footer-payment-info.module.css";

export function FooterPaymentInfo({ dark = false, showBranding = true }: { dark?: boolean; showBranding?: boolean }) {
  return <div className={`${styles.info} ${dark ? styles.dark : ""}`} data-footer-payment-info="">
    <div className={styles.merchant}>
      <span>Trgovac</span>
      <strong>{paymentMerchant.legalName}</strong>
    </div>
    {showBranding && <PaymentBranding variant="footer" tone={dark ? "dark" : "light"} />}
  </div>;
}
