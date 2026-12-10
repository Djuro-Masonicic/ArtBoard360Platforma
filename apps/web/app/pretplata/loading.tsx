import { UiLoadingOverlay } from "@/components/ui-loading-overlay";

export default function LoadingSubscriptionPage() {
  return <UiLoadingOverlay active label="Pripremamo podatke o pretplati" detail="Učitavamo plan, cijene i status plaćanja." />;
}
