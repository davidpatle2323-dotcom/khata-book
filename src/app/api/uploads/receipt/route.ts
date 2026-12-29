import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { requireBusinessAccess } from "@/lib/tenant";
import { enforceRateLimit } from "@/lib/rate-limit";
import { AppError, created, handleApiError } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function verifyImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    await enforceRateLimit("upload", `upload:${user.id}`);

    const env = getEnv();
    const formData = await request.formData();
    const rawBusinessId = formData.get("businessId");
    const businessId = uuidSchema.parse(rawBusinessId);
    await requireBusinessAccess(user.id, businessId, ["OWNER", "MANAGER"]);

    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError(400, "MISSING_FILE", "Attach an image file under 'file'.");
    }

    const ext = ALLOWED_MIME_EXT[file.type];
    if (!ext) {
      throw new AppError(
        400,
        "INVALID_FILE_TYPE",
        "Only JPEG, PNG, and WebP receipt images are allowed."
      );
    }

    if (file.size <= 0 || file.size > env.MAX_UPLOAD_SIZE_BYTES) {
      throw new AppError(
        400,
        "FILE_TOO_LARGE",
        `Receipt image must be smaller than ${Math.round(env.MAX_UPLOAD_SIZE_BYTES / (1024 * 1024))} MB.`
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!verifyImageMagicBytes(buffer, file.type)) {
      throw new AppError(
        400,
        "INVALID_IMAGE_CONTENT",
        "Uploaded file content does not match its declared image type."
      );
    }

    if (env.NODE_ENV === "production" && !env.BLOB_READ_WRITE_TOKEN) {
      throw new AppError(
        503,
        "STORAGE_NOT_CONFIGURED",
        "Receipt image storage is not configured in production."
      );
    }

    const filename = `${randomUUID()}.${ext}`;
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadsDir, { recursive: true });
    await writeFile(path.join(uploadsDir, filename), buffer);

    return created({
      url: `/uploads/${filename}`,
      mimeType: file.type,
      sizeBytes: file.size,
    });
  } catch (error) {
    return handleApiError(error, "POST /api/uploads/receipt");
  }
}
