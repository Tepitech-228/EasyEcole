ALTER TABLE aut_passkey_credentials
  ADD COLUMN rpId VARCHAR(255) NULL AFTER credentialId;

ALTER TABLE aut_passkey_challenges
  ADD COLUMN origin VARCHAR(512) NULL AFTER challenge,
  ADD COLUMN rpId VARCHAR(255) NULL AFTER origin;
