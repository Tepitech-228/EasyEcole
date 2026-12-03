import { logHikvisionDiagnostic } from "../../../modules/inscription/services/HikvisionDiagnosticLogger";

describe("logHikvisionDiagnostic", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("writes structured diagnostics while redacting sensitive values", () => {
    const write = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const secretToken = `ptk_${"A".repeat(43)}`;

    logHikvisionDiagnostic("warn", {
      phase: "callback_requete_reponse",
      terminalToken: secretToken,
      password: "secret-password",
      userName: "Private Name",
      message: `Request failed with Bearer ${secretToken}; token=${secretToken}`,
      diagnostic: {
        structure: {
          employeeNoString: "string",
          name: "string"
        }
      }
    });

    const output = String(write.mock.calls[0][0]);
    const entry = JSON.parse(output.replace("[HIKVISION_DIAGNOSTIC] ", ""));

    expect(entry).toMatchObject({
      level: "warn",
      system: "easyecole-backend",
      module: "hikvision",
      phase: "callback_requete_reponse",
      terminalToken: "[REDACTED]",
      password: "[REDACTED]",
      userName: "[REDACTED]",
      diagnostic: {
        structure: {
          employeeNoString: "string",
          name: "string"
        }
      }
    });
    expect(output).not.toContain(secretToken);
    expect(output).not.toContain("secret-password");
    expect(output).not.toContain("Private Name");
    expect(entry.message).toContain("Bearer [REDACTED]");
  });
});
