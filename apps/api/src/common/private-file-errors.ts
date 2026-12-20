import { HttpException } from "@nestjs/common";

export const privateFileCodes = ["PRIVATE_FILE_BUSY", "PRIVATE_FILE_READ_UNAVAILABLE", "PRIVATE_FILE_INTEGRITY_MISMATCH", "PRIVATE_FILE_CONFIGURATION"] as const;
export type PrivateFileCode = typeof privateFileCodes[number];
export class PrivateFileError extends HttpException {
  constructor(readonly code: PrivateFileCode) {
    super({ message: code === "PRIVATE_FILE_BUSY" ? "File delivery is busy. Please retry." : "File temporarily unavailable.", code }, 503);
  }
}
