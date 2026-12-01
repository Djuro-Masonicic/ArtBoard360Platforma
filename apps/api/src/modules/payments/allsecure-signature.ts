import { createHash, createHmac } from "node:crypto";

type AllSecureSignatureInput ={
    method: string;
    requestUri: string;
    body: string | Buffer;
    contentType:string;
    date:string;
    sharedSecret:string;
}

export function createAllSecureSignature({
    method, requestUri, body, contentType, date, sharedSecret
}: AllSecureSignatureInput) :string{
   const bodyHash = createHash("sha512")
  .update(body)
  .digest("hex");

    const message =[
        method.toUpperCase(),
        bodyHash,
        contentType, 
        date,
        requestUri,
    ].join("\n");

    return createHmac("sha512", sharedSecret)
    .update(message, "utf8")
    .digest("base64");
}