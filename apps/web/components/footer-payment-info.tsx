import { paymentMerchant } from "@/lib/payment-merchant";
import { PaymentBranding } from "./payment-branding";
import styles from "./footer-payment-info.module.css";

export function FooterPaymentInfo({ dark = false, showBranding = true }: { dark?: boolean; showBranding?: boolean }) {
  return <div className={`${styles.info} ${dark ? styles.dark : ""}`} data-footer-payment-info="">
    <div className={styles.merchant}>
      <span>Trgovac</span>
      <strong>{paymentMerchant.legalName}</strong>
      <address className={styles.contact} aria-label="Kontakt za transakcije i uplate">
        <span>{paymentMerchant.address}</span>
        <div className={styles.contactLinks}>
          {paymentMerchant.phone && <a href={`tel:${paymentMerchant.phone.replace(/[^\d+]/g, "")}`}>{paymentMerchant.phone}</a>}
          <a href={`mailto:${paymentMerchant.email}`}>{paymentMerchant.email}</a>
        </div>
        {paymentMerchant.supportHours && <span>Radno vrijeme: {paymentMerchant.supportHours}</span>}
      </address>
    </div>
    {showBranding && <PaymentBranding variant="footer" tone={dark ? "dark" : "light"} />}
  </div>;
}
