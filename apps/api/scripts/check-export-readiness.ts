import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { env } from "../src/config/env";
import { PromotionGenerator } from "../src/modules/promotions/promotion.generator";
import { svgPromotionAvailable } from "../src/modules/promotions/promotion-svg.generator";
import { rendererVersionFor } from "@artboard/promotion-renderer";

// Read-only diagnostics. No database access, uploads, object deletes or secrets
// in the output. Run inside the API container to inspect its actual environment.
async function main() {
  const configured = Boolean(env.r2PrivatePdfBucketName);
  const separate = configured && env.r2PrivatePdfBucketName !== env.r2BucketName;
  let reachable = false;
  let storageError: string | null = null;
  if (separate) {
    const client = new S3Client({
      region: "auto",
      endpoint: `https://${env.r2AccountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env.r2AccessKeyId, secretAccessKey: env.r2SecretAccessKey },
      maxAttempts: 1,
    });
    try {
      await client.send(new HeadBucketCommand({ Bucket: env.r2PrivatePdfBucketName }), { abortSignal: AbortSignal.timeout(15_000) });
      reachable = true;
    } catch (error: unknown) {
      storageError = error instanceof Error ? error.name : "StorageCheckFailed";
    } finally { client.destroy(); }
  }

  const fontsReady = svgPromotionAvailable();
  let renderReady = false;
  let renderError: string | null = null;
  if(fontsReady) {
    try {
      const image = await sharp({create:{width:100,height:100,channels:3,background:'#bbb'}}).png().toBuffer();
      const uri = 'data:image/png;base64,'+image.toString('base64');
      const generator = new PromotionGenerator({readQrSourceImage:async()=>uri} as any);
      const config = {template:0,version:0,color:'light' as const,language:'ME' as const,name:'ArtBoard',instagram:'@artboard',title:null,description:'',signature:'logo' as const,artworkIds:['fixture']};
      const source = {name:'ArtBoard',avatar:uri,form:'n',profileUrl:'https://fixture.invalid',shortUrl:'fixture.invalid',qrPath:'',qrView:'0 0 1 1',works:[{id:'fixture',title:'Fixture',imageUrl:uri}]};
      await generator.generate({config,source,rendererVersion:rendererVersionFor(config,source)},async body=>{renderReady=(await sharp(body).metadata()).width===1080;});
    } catch(error:unknown) {renderError=error instanceof Error?error.name:'RenderCheckFailed';}
  }
  const report = {
    privateStorage: { configured, separate, reachable, error: storageError },
    generator: { renderer: "native-svg", renderReady, fontsReady, error: renderError },
    ready: { portfolio: reachable, qrCard: reachable, generator: reachable && renderReady && fontsReady },
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.ready.generator) process.exitCode = 1;
}

main().catch(() => {
  console.error("Export readiness check failed before completion. Check the required API environment variables.");
  process.exitCode = 1;
});
