import { UiLoadingOverlay } from "@/components/ui-loading-overlay";

export default function LoadingPage() {
  return <UiLoadingOverlay active label="Učitavamo stranicu" detail="Sadržaj će se prikazati čim bude spreman." />;
}
