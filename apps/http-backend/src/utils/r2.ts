import crypto from "node:crypto";
import { AppError } from "./AppError.js";
import { env } from "./env.js";

interface R2Config {
  endpoint: URL;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  signedUrlTtlSeconds: number;
}

function getR2Config(): R2Config {
  const {
    R2_ENDPOINT,
    R2_REGION,
    R2_BUCKET_NAME,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_SIGNED_URL_TTL_SECONDS,
  } = env;

  if (
    !R2_ENDPOINT ||
    !R2_BUCKET_NAME ||
    !R2_ACCESS_KEY_ID ||
    !R2_SECRET_ACCESS_KEY
  ) {
    throw new AppError(
      500,
      "Cloudflare R2 credentials are not configured in environment variables",
    );
  }

  return {
    endpoint: new URL(R2_ENDPOINT),
    region: R2_REGION || "auto",
    bucket: R2_BUCKET_NAME,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    signedUrlTtlSeconds: R2_SIGNED_URL_TTL_SECONDS,
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeS3Path(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function getSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

function formatAmzDates(now = new Date()) {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function buildCanonicalQuery(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map(
      (key) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(params[key] ?? "")}`,
    )
    .join("&");
}

/**
 * Generates an AWS SigV4 presigned URL compatible with Cloudflare R2
 * (path-style: <R2_ENDPOINT>/<bucket>/<objectKey>).
 */
function createPresignedUrl(
  method: "GET" | "PUT",
  storageKey: string,
  expiresInSeconds?: number,
  extraQueryParams: Record<string, string> = {},
): string {
  const cfg = getR2Config();
  const ttl = expiresInSeconds ?? cfg.signedUrlTtlSeconds;
  const { amzDate, dateStamp } = formatAmzDates();
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const basePath = cfg.endpoint.pathname.replace(/\/+$/, "");
  const canonicalUri = `${basePath}/${encodeURIComponent(cfg.bucket)}/${encodeS3Path(storageKey)}`;

  const queryParams: Record<string, string> = {
    ...extraQueryParams,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(ttl),
    "X-Amz-SignedHeaders": "host",
  };

  const canonicalQuery = buildCanonicalQuery(queryParams);
  const canonicalHeaders = `host:${cfg.endpoint.host}\n`;
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSigningKey(
    cfg.secretAccessKey,
    dateStamp,
    cfg.region,
    "s3",
  );
  const signature = crypto
    .createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  return `${cfg.endpoint.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export const R2Storage = {
  createUploadUrl(storageKey: string, expiresInSeconds?: number): string {
    return createPresignedUrl("PUT", storageKey, expiresInSeconds);
  },

  createDownloadUrl(
    storageKey: string,
    fileName?: string,
    expiresInSeconds?: number,
  ): string {
    const extra: Record<string, string> = {};
    if (fileName) {
      const safeName = fileName.replace(/"/g, "");
      extra["response-content-disposition"] =
        `attachment; filename="${safeName}"`;
    }
    return createPresignedUrl("GET", storageKey, expiresInSeconds, extra);
  },

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const url = createPresignedUrl("GET", storageKey, 120);
    const res = await fetch(url);
    if (!res.ok) {
      throw new AppError(
        502,
        `Failed to fetch object from Cloudflare R2 (status ${res.status})`,
      );
    }
    return Buffer.from(await res.arrayBuffer());
  },

  async deleteObject(storageKey: string): Promise<void> {
    const cfg = getR2Config();
    const { amzDate, dateStamp } = formatAmzDates();
    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const basePath = cfg.endpoint.pathname.replace(/\/+$/, "");
    const canonicalUri = `${basePath}/${encodeURIComponent(cfg.bucket)}/${encodeS3Path(storageKey)}`;
    const payloadHash = sha256Hex("");

    const canonicalHeaders = [
      `host:${cfg.endpoint.host}`,
      `x-amz-content-sha256:${payloadHash}`,
      `x-amz-date:${amzDate}`,
    ].join("\n");

    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      "DELETE",
      canonicalUri,
      "",
      `${canonicalHeaders}\n`,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const signingKey = getSigningKey(
      cfg.secretAccessKey,
      dateStamp,
      cfg.region,
      "s3",
    );
    const signature = crypto
      .createHmac("sha256", signingKey)
      .update(stringToSign, "utf8")
      .digest("hex");

    const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const res = await fetch(`${cfg.endpoint.origin}${canonicalUri}`, {
      method: "DELETE",
      headers: {
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authorization,
      },
    });

    if (!res.ok && res.status !== 404) {
      throw new AppError(
        502,
        `Failed to delete object from Cloudflare R2 (status ${res.status})`,
      );
    }
  },
};
