import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { isIP } from "net";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { ChildProcess, spawn } from "child_process";
import { PointageTerminal } from "../models/PointageTerminal";
import { getPersistedMasterKey } from "../../../core/services/EncryptionService";
import { HikvisionAlertStreamParser } from "./HikvisionAlertStreamParser";
import LegacyStudentPhotoService from "./LegacyStudentPhotoService";

export interface HikvisionAccessEvent {
    pin: string;
    date: string;
    time: string;
}

/**
 * Certains firmwares Hikvision refusent les separateurs (-, _) dans employeeNo.
 * On conserve le matricule en base et on n'envoie qu'une forme alphanumerique
 * stable a l'appareil.
 */
export function normalizeHikvisionEmployeeNo(value: string): string {
    return value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
}

export function prepareHikvisionEnrollmentEmployeeNo(value: string): string {
    const matricule = value.trim();
    if (!/^[A-Za-z0-9._ -]{1,64}$/.test(matricule)) return "";
    const normalized = matricule.replace(/[^A-Za-z0-9]/g, "");
    return normalized.length <= 32 ? normalized : "";
}

/**
 * Droits d'acces appliques par defaut aux comptes synchronises.
 * Sans doorRight ni planTemplateNo, le terminal reconnait le visage mais
 * affiche "aucune autorisation" et ne journalise aucun evenement.
 */
const DEFAULT_DOOR_RIGHT = "1";
const DEFAULT_RIGHT_PLAN = [{ doorNo: 1, planTemplateNo: "1" }];

const ACCESS_CONTROL_DENIED_MESSAGE = "Le compte ISAPI est authentifié mais n'a pas les droits nécessaires pour gérer les utilisateurs/visages (AccessControl). Utilisez le compte administrateur du terminal ou accordez les droits ISAPI.";

/**
 * Clé de chiffrement des identifiants ISAPI.
 * Priorité à la variable d'environnement (si valide), sinon repli sur la clé
 * persistée .keys/master.key, créée automatiquement si elle n'existe pas.
 * Ce repli évite un 503 quand l'entrypoint n'a pas pu exporter la clé.
 */
function getMasterKey(): Buffer {
    const masterKeyHex = process.env.ENCRYPTION_MASTER_KEY?.trim();
    if (masterKeyHex && /^[a-fA-F0-9]{64}$/.test(masterKeyHex)) {
        return Buffer.from(masterKeyHex, "hex");
    }
    if (masterKeyHex) {
        console.warn("[Hikvision] ENCRYPTION_MASTER_KEY invalide (64 caracteres hex attendus) — repli sur .keys/master.key.");
    }
    try {
        return getPersistedMasterKey();
    } catch (error) {
        throw new Error(`ENCRYPTION_MASTER_KEY absente et cle persistee illisible: ${(error as Error).message}`);
    }
}

function encryptPassword(password: string): string {
    const key = getMasterKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), encrypted].map((part: Buffer) => part.toString("base64")).join(".");
}

function decryptPassword(encryptedValue: string): string {
    const key = getMasterKey();
    const [ivValue, tagValue, encryptedValuePart] = encryptedValue.split(".");
    if (!ivValue || !tagValue || !encryptedValuePart) throw new Error("Stored Hikvision credential is malformed.");
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64"));
    return Buffer.concat([
        decipher.update(Buffer.from(encryptedValuePart, "base64")),
        decipher.final()
    ]).toString("utf8");
}

export function buildTerminalUrl(terminal: PointageTerminal, path: string): URL {
    // L'adresse peut etre une IP du LAN ou un hostname de tunnel inverse
    // (Cloudflare Tunnel, VPN + DNS interne) pour un terminal distant.
    if (!terminal.sourceIp) throw new Error("Ce terminal n’a pas d’adresse (IP ou hostname) configurée pour ISAPI.");
    const address = terminal.sourceIp.trim();
    const scheme = terminal.hikvisionHttps ? "https" : "http";
    const host = isIP(address) === 6 ? `[${address}]` : address;
    const port = terminal.hikvisionPort ?? (terminal.hikvisionHttps ? 443 : 80);
    return new URL(`${scheme}://${host}:${port}${path}`);
}

/**
 * Cloudflare Access peut proteger le hostname du tunnel inverse. Le jeton de
 * service n'est envoye qu'aux cibles non-IP pour ne pas le divulguer aux
 * pointeuses du LAN. Variables optionnelles :
 * HIKVISION_TUNNEL_ACCESS_CLIENT_ID / HIKVISION_TUNNEL_ACCESS_CLIENT_SECRET.
 */
export function getTunnelAccessHeaders(url: URL): string[] {
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(hostname) !== 0) return [];
    const clientId = process.env.HIKVISION_TUNNEL_ACCESS_CLIENT_ID?.trim();
    const clientSecret = process.env.HIKVISION_TUNNEL_ACCESS_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return [];
    return ["-H", `CF-Access-Client-Id: ${clientId}`, "-H", `CF-Access-Client-Secret: ${clientSecret}`];
}

interface CurlResponse {
    status: number;
    body: string;
}

export interface HikvisionConnectionTestResult {
    serveurVersTerminal: {
        requeteDeviceInfo: {
            methode: "GET";
            chemin: "/ISAPI/System/deviceInfo";
            url: string;
            statutHttp: number;
            reponseRecue: boolean;
            terminalHikvisionReconnu: boolean;
            numeroSerieCompatible: boolean;
        };
        requeteAccessControl: {
            methode: "GET";
            chemin: "/ISAPI/AccessControl/UserInfo/Count?format=json";
            url: string;
            statutHttp: number;
            reponseRecue: boolean;
            autorisationVerifiee: boolean;
            endpointSupporte: boolean;
        };
        statut: "ok";
    };
    retourTerminalVersServeur: {
        statut: "non_verifie_par_le_test_isapi";
        transport: "alertStream";
        message: string;
    };
}

export function getCurlExecutable(platform: NodeJS.Platform = process.platform): string {
    return platform === "win32" ? "curl.exe" : "curl";
}

function runCurl(args: string[], timeoutMs: number): Promise<CurlResponse> {
    return new Promise((resolve, reject) => {
        const curlArgs = [...args, "-s", "-w", "\\n__HTTP_CODE__%{http_code}"];
        const proc = spawn(getCurlExecutable(), curlArgs, { windowsHide: true });
        let stdout = "";
        let stderr = "";
        proc.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
        proc.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
        const timer = setTimeout(() => { proc.kill(); reject(new Error("Hikvision curl request timeout")); }, timeoutMs);
        proc.on("close", () => {
            clearTimeout(timer);
            const marker = stdout.lastIndexOf("__HTTP_CODE__");
            const codeText = marker >= 0 ? stdout.slice(marker + "__HTTP_CODE__".length).trim() : "0";
            const body = marker >= 0 ? stdout.slice(0, marker).replace(/\n$/, "") : stdout;
            resolve({ status: Number(codeText) || 0, body: body || stderr });
        });
        proc.on("error", (err) => { clearTimeout(timer); reject(err); });
    });
}

export function buildFaceUploadMultipartArgs(personPath: string, imagePath: string, imageContentType: string): string[] {
    return [
        "-F", `FaceDataRecord=<${personPath};type=application/json`,
        "-F", `FaceImage=@${imagePath};type=${imageContentType}`
    ];
}

async function requestWithDigest(
    terminal: PointageTerminal,
    path: string,
    signal?: AbortSignal,
    method = "GET",
    body?: string | FormData,
    contentType?: string
): Promise<CurlResponse> {
    const url = buildTerminalUrl(terminal, path);
    const username = terminal.hikvisionUsername;
    const encryptedPassword = terminal.hikvisionPasswordEncrypted;
    if (!username || !encryptedPassword) throw new Error("Hikvision terminal credentials are not configured.");
    const password = decryptPassword(encryptedPassword);
    const args = ["--digest", "-u", `${username}:${password}`, "-X", method, "--connect-timeout", "10", "--max-time", "25"];
    args.push(...getTunnelAccessHeaders(url));
    // Les terminaux Hikvision exposent un certificat auto-signe : sans -k, curl
    // echoue en verification TLS et l'API renvoie un 502 trompeur.
    if (terminal.hikvisionHttps) args.push("-k");
    if (signal?.aborted) throw new Error("Hikvision request aborted.");
    if (typeof body === "string") {
        args.push("-H", `Content-Type: ${contentType || "application/json"}`, "--data-binary", body);
    } else if (body instanceof FormData) {
        throw new Error("Multipart FormData must be sent through the dedicated face upload path.");
    }
    args.push(url.toString());
    const result = await runCurl(args, 30000);
    if (result.status === 401) throw new Error("Hikvision rejected the HTTP Digest credentials.");
    if (result.status === 0) {
        const detail = result.body.trim().replace(/\s+/g, " ").slice(0, 180);
        throw new Error(
            `Terminal Hikvision injoignable à l’adresse ${url.hostname}:${url.port || (terminal.hikvisionHttps ? "443" : "80")}.` +
            (detail ? ` (${detail})` : " Vérifiez l’adresse, le port et le tunnel.")
        );
    }
    return result;
}

async function isSuccessfulHikvisionResponse(response: Response | CurlResponse): Promise<{ success: boolean; detail: string }> {
    const body = "text" in response && typeof response.text === "function" ? await response.text() : (response as CurlResponse).body;
    const statusOk = "ok" in response ? (response as Response).ok : ((response as CurlResponse).status >= 200 && (response as CurlResponse).status < 300);
    const statusCode = body.match(/<(?:\w+:)?statusCode\b[^>]*>\s*(\d+)\s*<\//i)?.[1]
        || body.match(/"statusCode"\s*:\s*"?(\d+)"?/i)?.[1];
    return {
        success: statusOk && (!statusCode || statusCode === "1"),
        detail: body.slice(0, 300)
    };
}

function xmlValue(xml: string, name: string): string | null {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = xml.match(new RegExp(`<(?:(?:\\w+):)?${escapedName}\\b[^>]*>([^<]*)<\\/`, "i"));
    return match ? match[1].trim() : null;
}

export function parseHikvisionAccessEvents(xml: string): HikvisionAccessEvent[] {
    const events: HikvisionAccessEvent[] = [];
    const eventPattern = /<(?:\w+:)?EventNotificationAlert\b[^>]*>([\s\S]*?)<\/(?:\w+:)?EventNotificationAlert\s*>/gi;
    let match: RegExpExecArray | null;
    while ((match = eventPattern.exec(xml))) {
        const event = match[1];
        if (xmlValue(event, "eventType") !== "AccessControllerEvent") continue;
        if ((xmlValue(event, "eventState") || "").toLowerCase() !== "active") continue;
        const accessEvent = event.match(/<(?:\w+:)?AccessControllerEvent\b[^>]*>([\s\S]*?)<\/(?:\w+:)?AccessControllerEvent\s*>/i)?.[1];
        if (!accessEvent || (xmlValue(accessEvent, "currentVerifyMode") || "").toLowerCase() !== "face") continue;
        if (xmlValue(accessEvent, "majorEventType") !== "5" || xmlValue(accessEvent, "subEventType") !== "75") continue;
        const pin = xmlValue(accessEvent, "employeeNoString") || xmlValue(accessEvent, "employeeNo");
        const timestamp = xmlValue(event, "dateTime");
        if (!pin || pin.length > 64 || !timestamp) continue;
        const parsed = timestamp.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
        if (!parsed) continue;
        const [, year, month, day, hour, minute, second] = parsed;
        const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
        if (
            date.getUTCFullYear() !== Number(year) ||
            date.getUTCMonth() !== Number(month) - 1 ||
            date.getUTCDate() !== Number(day) ||
            Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59
        ) continue;
        events.push({ pin, date: `${year}-${month}-${day}`, time: `${hour}:${minute}:${second}` });
    }
    return events;
}

export async function readEnrollmentPhoto(
    photoFilename: string,
    photoRoot: string,
    legacyStudentPhotoDirectory?: string
): Promise<{ photo: Buffer; photoPath: string }> {
    const resolvedPhotoRoot = path.resolve(photoRoot);
    const photoPath = path.resolve(resolvedPhotoRoot, photoFilename);
    if (
        path.dirname(photoPath) !== resolvedPhotoRoot
        || path.basename(photoFilename) !== photoFilename
    ) {
        throw new Error("Profile photo path is invalid for Hikvision enrollment.");
    }

    try {
        return { photo: await fs.readFile(photoPath), photoPath };
    } catch (error) {
        if (
            (error as NodeJS.ErrnoException).code !== "ENOENT"
            || !legacyStudentPhotoDirectory
        ) {
            throw error;
        }
    }

    const legacyFilename = await LegacyStudentPhotoService.resolvePhotoReference(
        photoFilename,
        legacyStudentPhotoDirectory
    );
    if (!legacyFilename) {
        throw new Error(
            `Profile photo is missing from the primary and legacy storage locations: ${photoPath}`
        );
    }
    const legacyPhotoPath = path.join(legacyStudentPhotoDirectory, legacyFilename);
    return { photo: await fs.readFile(legacyPhotoPath), photoPath: legacyPhotoPath };
}

export const HIKVISION_PHOTO_UPLOAD_LIMIT_BYTES = 200 * 1024;
const HIKVISION_PHOTO_TARGET_BYTES = HIKVISION_PHOTO_UPLOAD_LIMIT_BYTES - 10 * 1024;

export async function compressHikvisionPhoto(photo: Buffer): Promise<Buffer> {
    const sharp = (await import("sharp")).default;
    const dimensions = [640, 512, 400, 320, 256];
    const qualities = [80, 60, 40];

    for (const dimension of dimensions) {
        for (const quality of qualities) {
            const compressed = await sharp(photo)
                .rotate()
                .resize({
                    width: dimension,
                    height: dimension,
                    fit: "inside",
                    withoutEnlargement: true
                })
                .jpeg({ quality })
                .toBuffer();
            if (compressed.length <= HIKVISION_PHOTO_TARGET_BYTES) {
                return compressed;
            }
        }
    }

    throw new Error("Profile photo could not be compressed below the Hikvision 200 KB upload limit.");
}

export default class HikvisionIsapiService {
    static encryptCredential(password: string): string {
        return encryptPassword(password);
    }

    static async testConnection(terminal: PointageTerminal): Promise<HikvisionConnectionTestResult> {
        const controller = new AbortController();
        let timer = setTimeout(() => controller.abort(), 8000);
        try {
            const deviceInfoPath = "/ISAPI/System/deviceInfo";
            const response = await requestWithDigest(terminal, deviceInfoPath, controller.signal);
            if (response.status < 200 || response.status >= 300) throw new Error(`Hikvision device returned HTTP ${response.status}.`);
            const body = response.body;
            if (!body.includes("deviceInfo") && !body.includes("DeviceInfo")) {
                throw new Error("The configured address did not return a Hikvision deviceInfo response.");
            }
            const serialNumber = body.match(/<(?:\w+:)?serialNumber\b[^>]*>([^<]+)<\//i)?.[1]?.trim();
            const configuredSerialNumber = (terminal.serialNumber || "").trim();
            // Hikvision renvoie parfois une série composite (modèle + date + firmware + série courte).
            // La fiche peut contenir la série courte de l'étiquette : on accepte donc le suffixe.
            const normaliserSerie = (valeur: string) => valeur.replace(/\s+/g, "").toUpperCase();
            const serieAppareil = normaliserSerie(serialNumber || "");
            const serieFiche = normaliserSerie(configuredSerialNumber);
            const serieCompatible = !serieAppareil || (
                !!serieFiche && (
                    serieAppareil === serieFiche ||
                    (serieFiche.length >= 4 && serieAppareil.endsWith(serieFiche))
                )
            );
            if (!serieCompatible) {
                throw new Error(
                    `Numéro de série incompatible : l'appareil ${terminal.sourceIp || terminal.serialNumber} renvoie « ${serialNumber} », ` +
                    `la fiche du terminal contient « ${configuredSerialNumber} ».`
                );
            }

            // Lire deviceInfo ne prouve pas que le compte peut gérer les utilisateurs :
            // un compte restreint est refuse en 401/403 sur AccessControl, ce qui fait
            // echouer tous les enrolements. On verifie donc explicitement ce droit.
            clearTimeout(timer);
            timer = setTimeout(() => controller.abort(), 8000);
            const accessControlPath = "/ISAPI/AccessControl/UserInfo/Count?format=json";
            let accessControlResponse: CurlResponse;
            try {
                accessControlResponse = await requestWithDigest(
                    terminal,
                    accessControlPath,
                    controller.signal
                );
            } catch (error) {
                if (error instanceof Error && error.message === "Hikvision rejected the HTTP Digest credentials.") {
                    throw new Error(ACCESS_CONTROL_DENIED_MESSAGE);
                }
                throw error;
            }
            if (accessControlResponse.status === 401 || accessControlResponse.status === 403) {
                throw new Error(ACCESS_CONTROL_DENIED_MESSAGE);
            }
            if (accessControlResponse.status === 404) {
                // Certains firmwares anciens n'exposent pas cet endpoint : on n'echoue pas le test.
                console.warn(`[Hikvision] Le firmware du terminal ${terminal.serialNumber} ne supporte pas /ISAPI/AccessControl/UserInfo/Count : contrôle des droits AccessControl ignoré.`);
            } else if (accessControlResponse.status < 200 || accessControlResponse.status >= 300) {
                throw new Error(`Hikvision AccessControl returned HTTP ${accessControlResponse.status}.`);
            }
            return {
                serveurVersTerminal: {
                    requeteDeviceInfo: {
                        methode: "GET",
                        chemin: deviceInfoPath,
                        url: buildTerminalUrl(terminal, deviceInfoPath).toString(),
                        statutHttp: response.status,
                        reponseRecue: true,
                        terminalHikvisionReconnu: true,
                        numeroSerieCompatible: serieCompatible
                    },
                    requeteAccessControl: {
                        methode: "GET",
                        chemin: accessControlPath,
                        url: buildTerminalUrl(terminal, accessControlPath).toString(),
                        statutHttp: accessControlResponse.status,
                        reponseRecue: true,
                        autorisationVerifiee: accessControlResponse.status >= 200 && accessControlResponse.status < 300,
                        endpointSupporte: accessControlResponse.status !== 404
                    },
                    statut: "ok"
                },
                retourTerminalVersServeur: {
                    statut: "non_verifie_par_le_test_isapi",
                    transport: "alertStream",
                    message: "Ce test confirme les réponses ISAPI du terminal. La réception du flux retour est confirmée uniquement lorsqu'un événement alertStream est reçu."
                }
            };
        } finally {
            clearTimeout(timer);
        }
    }

    static startAccessEventStream(
        terminal: PointageTerminal,
        onEvent: (value: unknown) => void,
        onResponseHeaders?: (response: { status: number | null; contentType: string; boundary: string | null }) => void
    ): ChildProcess {
        const username = terminal.hikvisionUsername;
        const encryptedPassword = terminal.hikvisionPasswordEncrypted;
        if (!username || !encryptedPassword) throw new Error("Hikvision terminal credentials are not configured.");

        const url = buildTerminalUrl(terminal, "/ISAPI/Event/notification/alertStream");
        const args = ["--digest", "-u", `${username}:${decryptPassword(encryptedPassword)}`, "-N", "-i", "-sS", "--fail", "--connect-timeout", "10"];
        if (terminal.hikvisionHttps) args.push("-k");
        args.push(...getTunnelAccessHeaders(url));
        args.push(url.toString());

        const child = spawn(getCurlExecutable(), args, { windowsHide: true });
        const parser = new HikvisionAlertStreamParser(onEvent, onResponseHeaders);
        child.stdout.on("data", (chunk: Buffer) => parser.push(chunk));
        return child;
    }

    static enrollStudent(
        terminal: PointageTerminal,
        student: { employeeNo: string; name: string; photoFilename: string }
    ): Promise<void> {
        return HikvisionIsapiService.enrollPerson(terminal, {
            ...student,
            photoCategory: "apprenant"
        });
    }

    static async enrollPerson(
        terminal: PointageTerminal,
        student: {
            employeeNo: string;
            name: string;
            photoFilename: string;
            photoCategory: "apprenant" | "enseignant" | "personnel";
        }
    ): Promise<void> {
        const deviceEmployeeNo = prepareHikvisionEnrollmentEmployeeNo(student.employeeNo);
        if (!deviceEmployeeNo || !student.name.trim()) {
            throw new Error("Matricule or profile name is invalid for Hikvision enrollment.");
        }
        const photoDirectory = student.photoCategory === "apprenant"
            ? ["apprenants", "photos"]
            : student.photoCategory === "enseignant"
                ? ["enseignants", "photos"]
                : ["profiles"];
        const photoRoot = path.resolve(process.cwd(), "public", "auth", ...photoDirectory);
        const { photo, photoPath } = await readEnrollmentPhoto(
            student.photoFilename,
            photoRoot,
            student.photoCategory === "apprenant"
                ? LegacyStudentPhotoService.getLegacyPhotoDirectory()
                : undefined
        );
        if (photo.length === 0 || photo.length > 5 * 1024 * 1024) {
            throw new Error("Profile photo is empty or exceeds the Hikvision upload limit.");
        }
        const extension = path.extname(photoPath).toLowerCase();
        let uploadImage = photo;
        let uploadExtension = extension || ".jpg";
        if (extension === ".webp" || photo.length > HIKVISION_PHOTO_UPLOAD_LIMIT_BYTES) {
            uploadImage = await compressHikvisionPhoto(photo);
            uploadExtension = ".jpg";
        }
        const contentType = uploadExtension === ".png" ? "image/png" : "image/jpeg";
        const controller = new AbortController();
        // La reprise d'un visage existant supprime puis recree l'utilisateur :
        // elle peut depasser le delai d'un simple appel ISAPI.
        const timer = setTimeout(() => controller.abort(), 60000);
        try {
            const userInfo = {
                employeeNo: deviceEmployeeNo,
                name: student.name.trim().slice(0, 120),
                userType: "normal",
                Valid: {
                    enable: true,
                    beginTime: "2020-01-01T00:00:00",
                    endTime: "2037-12-31T23:59:59",
                    timeType: "local"
                },
                doorRight: DEFAULT_DOOR_RIGHT,
                RightPlan: DEFAULT_RIGHT_PLAN
            };
            const recordBody = JSON.stringify({ UserInfo: userInfo });
            const updateResponse = await requestWithDigest(
                terminal,
                "/ISAPI/AccessControl/UserInfo/Modify?format=json",
                controller.signal,
                "PUT",
                recordBody,
                "application/json"
            );
            const updateResult = await isSuccessfulHikvisionResponse(updateResponse);
            if (!updateResult.success) {
                const createResponse = await requestWithDigest(
                    terminal,
                    "/ISAPI/AccessControl/UserInfo/Record?format=json",
                    controller.signal,
                    "POST",
                    recordBody,
                    "application/json"
                );
                const createResult = await isSuccessfulHikvisionResponse(createResponse);
                if (!createResult.success) {
                    throw new Error(`Hikvision could not create the user (HTTP ${createResponse.status}): ${createResult.detail}`);
                }
            }

            const faceUrl = buildTerminalUrl(terminal, "/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json");
            const username = terminal.hikvisionUsername!;
            const password = decryptPassword(terminal.hikvisionPasswordEncrypted!);
            const personJson = JSON.stringify({
                faceLibType: "blackFD",
                FDID: "1",
                FPID: deviceEmployeeNo,
                name: student.name.trim().slice(0, 120)
            });
            const tempDir = os.tmpdir();
            await fs.mkdir(tempDir, { recursive: true });
            const uploadFace = async () => {
                const personPath = path.join(tempDir, `hikvision-person-${Date.now()}.json`);
                const imagePath = path.join(tempDir, `hikvision-face-${Date.now()}${uploadExtension}`);
                await fs.writeFile(personPath, personJson, "utf8");
                await fs.writeFile(imagePath, uploadImage);
                try {
                    const curlResult = await runCurl([
                        "--digest", "-u", `${username}:${password}`,
                        ...(terminal.hikvisionHttps ? ["-k"] : []),
                        "-X", "POST",
                        ...buildFaceUploadMultipartArgs(personPath, imagePath, contentType),
                        "--connect-timeout", "10",
                        "--max-time", "25",
                        ...getTunnelAccessHeaders(faceUrl),
                        faceUrl.toString()
                    ], 30000);
                    return { curlResult, faceResult: await isSuccessfulHikvisionResponse(curlResult) };
                } finally {
                    await fs.unlink(personPath).catch(() => { });
                    await fs.unlink(imagePath).catch(() => { });
                }
            };
            let faceAttempt = await uploadFace();
            if (!faceAttempt.faceResult.success && faceAttempt.faceResult.detail.includes("deviceUserAlreadyExistFace")) {
                // Le terminal refuse d'ajouter un second visage a un compte existant.
                // On supprime le compte puis on le recree avec ses droits avant de
                // reessayer l'enrolement.
                const deleteResponse = await requestWithDigest(
                    terminal,
                    "/ISAPI/AccessControl/UserInfo/Delete?format=json",
                    controller.signal,
                    "PUT",
                    JSON.stringify({ UserInfoDelCond: { EmployeeNoList: [{ employeeNo: deviceEmployeeNo }] } }),
                    "application/json"
                );
                const deleteResult = await isSuccessfulHikvisionResponse(deleteResponse);
                if (!deleteResult.success) {
                    throw new Error(`Hikvision could not reset the face (HTTP ${deleteResponse.status}): ${deleteResult.detail}`);
                }
                const recreateResponse = await requestWithDigest(
                    terminal,
                    "/ISAPI/AccessControl/UserInfo/Record?format=json",
                    controller.signal,
                    "POST",
                    recordBody,
                    "application/json"
                );
                const recreateResult = await isSuccessfulHikvisionResponse(recreateResponse);
                if (!recreateResult.success) {
                    throw new Error(`Hikvision could not recreate the user after the face reset (HTTP ${recreateResponse.status}): ${recreateResult.detail}`);
                }
                faceAttempt = await uploadFace();
            }
            if (!faceAttempt.faceResult.success) {
                throw new Error(`Hikvision face enrollment failed (HTTP ${faceAttempt.curlResult.status}): ${faceAttempt.faceResult.detail || faceAttempt.curlResult.body}`);
            }
        } finally {
            clearTimeout(timer);
        }
    }
}
