import { PrivateFileError } from "../private-file-errors";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";
import { emit, routeTemplate } from "../../observability/telemetry";
import { requestContext } from "../../observability/request-context";

/**
 * A single error shape keeps the frontend and future API consumers from having
 * to guess whether a failure came from Nest, Prisma, or a custom throw.
 */
@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    response.setHeader('Cache-Control', 'private, no-store');
    const report = () => {
      const observation = requestContext.getStore();
      if (observation?.errorReported) return;
      if (observation) observation.errorReported = true;
      emit('http.failed', { error: exception, routeId: routeTemplate(request.route?.path), method: request.method, statusCode: exception instanceof HttpException ? exception.getStatus() : 500 });
    };

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === "P2002") {
        response.status(HttpStatus.CONFLICT).json({
          statusCode: HttpStatus.CONFLICT,
          message: "A unique field already exists with this value.",
          path: routeTemplate(request.route?.path),
          timestamp: new Date().toISOString(),
        });
        return;
      }
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      if (statusCode >= 500) report();
      const payload = exception.getResponse();

      response.status(statusCode).json({
        statusCode,
        ...(exception instanceof PrivateFileError ? { code: exception.code } : {}),
        message:
          typeof payload === "string"
            ? payload
            : (payload as { message?: string | string[] }).message ?? exception.message,
        path: routeTemplate(request.route?.path),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    report();

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: "Internal server error",
      path: routeTemplate(request.route?.path),
      timestamp: new Date().toISOString(),
    });
  }
}
