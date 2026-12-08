import { proxyAllSecurePayment } from "@/lib/allsecure-payment-proxy";

export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return proxyAllSecurePayment(request, (await params).id, "portfolio", "retry");
}
