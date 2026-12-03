export interface HikvisionPushEvent {
  employeeNoString: string;
  name: string;
  date: string;
  time: string;
  major: number;
  minor: number;
}

export type HikvisionPushParseFailure =
  | "root_not_object"
  | "invalid_access_controller_event_json"
  | "invalid_event_log_json"
  | "access_controller_event_missing"
  | "employee_number_missing"
  | "employee_number_too_long"
  | "name_too_long"
  | "timestamp_invalid"
  | "major_event_invalid"
  | "minor_event_invalid";

export type HikvisionPushPayloadFormat =
  | "access_controller_event_json"
  | "event_log_json"
  | "event_log_object"
  | "direct_object"
  | "unknown";

export interface HikvisionPushPayloadShape {
  rootType: string;
  rootFields: Record<string, string>;
  eventFields: Record<string, string>;
}

export interface HikvisionPushParseResult {
  event: HikvisionPushEvent | null;
  format: HikvisionPushPayloadFormat;
  failure: HikvisionPushParseFailure | null;
  shape: HikvisionPushPayloadShape;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function valueType(value: unknown): string {
  if (value === undefined) return "missing";
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function payloadShape(
  root: unknown,
  payload: Record<string, unknown> | null = null,
  event: Record<string, unknown> | null = null
): HikvisionPushPayloadShape {
  const rootRecord = asRecord(root);
  const payloadRecord = payload || rootRecord;
  const rootFields = ["AccessControllerEvent", "event_log", "dateTime", "eventType"]
    .reduce<Record<string, string>>((fields, key) => {
      fields[key] = valueType(rootRecord?.[key]);
      return fields;
    }, {});
  const eventRecord = event || asRecord(payloadRecord?.AccessControllerEvent);
  const eventFields = [
    "employeeNoString",
    "employeeNo",
    "name",
    "time",
    "major",
    "majorEventType",
    "minor",
    "subEventType"
  ].reduce<Record<string, string>>((fields, key) => {
    fields[key] = valueType(eventRecord?.[key]);
    return fields;
  }, {});

  return {
    rootType: valueType(root),
    rootFields,
    eventFields
  };
}

function toEventNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

/**
 * Le terminal envoie un heartbeat sur le meme endpoint que les evenements.
 * Il doit recevoir un 200, sinon il finit par considerer l'hote comme
 * indisponible et cesse de pousser les pointages.
 */
export function isHikvisionHeartbeat(body: unknown): boolean {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? "");
  return /"eventType"\s*:\s*"heartBeat"/i.test(text) || /heartbeat/i.test(text);
}

/**
 * Extrait l'événement d'un push Hikvision.
 *
 * Deux formats sont rencontrés selon le firmware :
 * - multipart/form-data avec un champ texte `AccessControllerEvent` contenant
 *   le JSON complet (format observé sur DS-K1T342MFWX) ;
 * - ancien format avec un champ `event_log` (chaîne JSON ou objet).
 *
 * La date/heure de l'événement est conservée en heure locale du terminal
 * (celle portée par `dateTime`), et non convertie en UTC : le pointage doit
 * refléter l'heure de l'école.
 */
export function parseHikvisionPushEventDetailed(body: unknown): HikvisionPushParseResult {
  const outer = asRecord(body);
  if (!outer) {
    return {
      event: null,
      format: "unknown",
      failure: "root_not_object",
      shape: payloadShape(body)
    };
  }

  let payload = outer;
  let format: HikvisionPushPayloadFormat = "direct_object";

  // Format réellement envoyé par le terminal : le champ multipart
  // "AccessControllerEvent" arrive sous forme de chaîne JSON.
  if (typeof outer.AccessControllerEvent === "string") {
    format = "access_controller_event_json";
    try {
      const parsed = asRecord(JSON.parse(outer.AccessControllerEvent));
      if (!parsed) {
        return {
          event: null,
          format,
          failure: "invalid_access_controller_event_json",
          shape: payloadShape(body)
        };
      }
      payload = parsed;
    } catch {
      return {
        event: null,
        format,
        failure: "invalid_access_controller_event_json",
        shape: payloadShape(body)
      };
    }
  } else {
    const eventLog = outer.event_log;
    if (typeof eventLog === "string") {
      format = "event_log_json";
      try {
        const parsed = asRecord(JSON.parse(eventLog));
        if (!parsed) {
          return {
            event: null,
            format,
            failure: "invalid_event_log_json",
            shape: payloadShape(body)
          };
        }
        payload = parsed;
      } catch {
        return {
          event: null,
          format,
          failure: "invalid_event_log_json",
          shape: payloadShape(body)
        };
      }
    } else {
      const eventLogRecord = asRecord(eventLog);
      if (eventLogRecord) {
        payload = eventLogRecord;
        format = "event_log_object";
      }
    }
  }

  const event = asRecord(payload.AccessControllerEvent);
  if (!event) {
    return {
      event: null,
      format,
      failure: "access_controller_event_missing",
      shape: payloadShape(body, payload)
    };
  }

  const rawEmployeeNo = event.employeeNoString ?? event.employeeNo;
  const employeeNoString =
    typeof rawEmployeeNo === "string"
      ? rawEmployeeNo.trim()
      : typeof rawEmployeeNo === "number" && Number.isSafeInteger(rawEmployeeNo)
        ? String(rawEmployeeNo)
        : "";
  const name = typeof event.name === "string" ? event.name.trim() : "";
  const rawTime =
    typeof payload.dateTime === "string"
      ? payload.dateTime.trim()
      : typeof event.time === "string"
        ? event.time.trim()
        : "";
  const major = toEventNumber(event.major ?? event.majorEventType);
  const minor = toEventNumber(event.minor ?? event.subEventType);
  const timestamp = new Date(rawTime);
  const localTime = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(rawTime);

  let failure: HikvisionPushParseFailure | null = null;
  if (!employeeNoString) {
    failure = "employee_number_missing";
  } else if (employeeNoString.length > 64) {
    failure = "employee_number_too_long";
  } else if (name.length > 120) {
    failure = "name_too_long";
  } else if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(rawTime) ||
    !localTime ||
    !Number.isFinite(timestamp.getTime())
  ) {
    failure = "timestamp_invalid";
  } else if (!Number.isSafeInteger(major) || major < 0 || major > 65535) {
    failure = "major_event_invalid";
  } else if (!Number.isSafeInteger(minor) || minor < 0 || minor > 65535) {
    failure = "minor_event_invalid";
  }

  const shape = payloadShape(body, payload, event);
  if (failure) {
    return { event: null, format, failure, shape };
  }

  return {
    event: {
      employeeNoString,
      name,
      date: localTime![1],
      time: localTime![2],
      major,
      minor
    },
    format,
    failure: null,
    shape
  };
}

export function parseHikvisionPushEvent(body: unknown): HikvisionPushEvent | null {
  return parseHikvisionPushEventDetailed(body).event;
}
