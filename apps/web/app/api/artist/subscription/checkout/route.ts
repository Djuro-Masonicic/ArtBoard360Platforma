// Legacy simulated Premium checkout is retired. Use the AllSecure payment flow.
export async function POST() {
  return new Response(null, { status: 404 });
}
