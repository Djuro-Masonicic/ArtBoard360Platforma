import { Global, Module } from "@nestjs/common";

import { UploadLifecycleService } from "./upload-lifecycle.service";
import { R2StorageService } from "./r2-storage.service";

/**
 * Storage is a cross-cutting concern, so we expose it globally just like Prisma.
 * That keeps feature modules focused on application logic rather than provider setup.
 */
@Global()
@Module({
  providers: [R2StorageService, UploadLifecycleService],
  exports: [R2StorageService, UploadLifecycleService],
})
export class StorageModule {}
