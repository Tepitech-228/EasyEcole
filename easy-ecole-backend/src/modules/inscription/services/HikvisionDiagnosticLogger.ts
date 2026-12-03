export type HikvisionDiagnosticLevel = "info" | "warn" | "error";

const SENSITIVE_FIELD = /token|password|secret|authorization|employee.?no|matricule|^pin$|name|nom|prenom|photo|payload|requestbody|responsebody|face/i;
const MAX_STRING_LENGTH = 1000;
const SAFE_FIELD_TYPES = new Set(["missing", "null", "string", "number", "boolean", "object", "array"]);

function redactString(value: string): string {
  return value
    .replace(/\bptk_[A-Za-z0-9_-]{20,}\b/g, "[REDACTED]")
    .replace(/\b(Bearer\s+)[^\s"',]+/gi, "$1[REDACTED]")
    .replace(/((?:token|password|passwd|authorization|api[_-]?key)\s*[=:]\s*)[^&\s"',;]+/gi, "$1[REDACTED]")
    .replace(/(https?:\/\/)[^/@\s]+:[^/@\s]+@/gi, "$1[REDACTED]@")
    .slice(0, MAX_STRING_LENGTH);
}

function sanitize(value: unknown, key?: string, depth = 0, seen = new WeakSet<object>()): unknown {
  if (
    key &&
    SENSITIVE_FIELD.test(key) &&
    !(typeof value === "string" && SAFE_FIELD_TYPES.has(value))
  ) return "[REDACTED]";
  if (value === null || typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "undefined") return undefined;
  if (value instanceof Error) {
    return {
      name: redactString(value.name),
      message: redactString(value.message)
    };
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "Invalid Date" : value.toISOString();
  if (Buffer.isBuffer(value)) return { type: "Buffer", length: value.length };
  if (typeof value !== "object") return String(value);
  if (depth >= 6) return "[MaxDepth]";
  if (seen.has(value)) return "[Circular]";
  seen.add(value);

  if (Array.isArray(value)) {
    const result = value.slice(0, 50).map(item => sanitize(item, undefined, depth + 1, seen));
    seen.delete(value);
    return result;
  }

  const result = Object.keys(value).slice(0, 50).reduce<Record<string, unknown>>((items, field) => {
    const sanitized = sanitize((value as Record<string, unknown>)[field], field, depth + 1, seen);
    if (sanitized !== undefined) items[field] = sanitized;
    return items;
  }, {});
  seen.delete(value);
  return result;
}

export function logHikvisionDiagnostic(
  level: HikvisionDiagnosticLevel,
  details: Record<string, unknown>
): void {
  const entry = sanitize({
    ...details,
    timestamp: new Date().toISOString(),
    level,
    system: "easyecole-backend",
    module: "hikvision"
  }) as Record<string, unknown>;
  console[level](`[HIKVISION_DIAGNOSTIC] ${JSON.stringify(entry)}`);
}
