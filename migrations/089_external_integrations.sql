CREATE TABLE IF NOT EXISTS ext_applications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(100) NOT NULL,
  clientId VARCHAR(100) NOT NULL,
  clientSecretHash VARCHAR(64) NOT NULL,
  environment ENUM('local','recette','production') NOT NULL DEFAULT 'recette',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  allowedScopes TEXT NOT NULL,
  allowedRoutes TEXT NOT NULL,
  allowedSiteIds TEXT NOT NULL,
  allowedIpAddresses TEXT NOT NULL,
  webhookUrl VARCHAR(500) NULL,
  webhookSecretEncrypted TEXT NULL,
  rateLimitPerMinute INT UNSIGNED NOT NULL DEFAULT 300,
  expiresAt DATETIME NULL,
  lastUsedAt DATETIME NULL,
  createdAt DATETIME NULL,
  updatedAt DATETIME NULL,
  deletedAt DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_applications_code (code),
  UNIQUE KEY uq_ext_applications_client (clientId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ext_applications'
    AND COLUMN_NAME = 'allowedRoutes'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ext_applications` ADD COLUMN `allowedRoutes` TEXT NOT NULL',
  'SELECT ''colonne allowedRoutes deja presente''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS ext_route_keys (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  applicationId INT UNSIGNED NOT NULL,
  routeKeyId VARCHAR(100) NOT NULL,
  routePath VARCHAR(500) NOT NULL,
  keyHash VARCHAR(64) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expiresAt DATETIME NULL,
  createdAt DATETIME NULL,
  updatedAt DATETIME NULL,
  deletedAt DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_route_keys_pair (applicationId, routePath),
  UNIQUE KEY uq_ext_route_keys_id (routeKeyId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ext_webhook_deliveries (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  applicationId INT UNSIGNED NOT NULL,
  deliveryId VARCHAR(100) NOT NULL,
  eventType VARCHAR(150) NOT NULL,
  payloadJson LONGTEXT NOT NULL,
  status ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  attemptCount INT UNSIGNED NOT NULL DEFAULT 0,
  lastHttpStatus INT UNSIGNED NULL,
  lastError VARCHAR(1000) NULL,
  nextAttemptAt DATETIME NULL,
  deliveredAt DATETIME NULL,
  createdAt DATETIME NULL,
  updatedAt DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_deliveries_delivery (deliveryId),
  KEY idx_ext_deliveries_application_status (applicationId, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ext_audit_logs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  applicationId INT UNSIGNED NULL,
  requestId VARCHAR(100) NOT NULL,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(500) NOT NULL,
  httpStatus INT UNSIGNED NOT NULL,
  ipAddress VARCHAR(100) NULL,
  siteId INT UNSIGNED NULL,
  durationMs INT UNSIGNED NOT NULL DEFAULT 0,
  createdAt DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_ext_audit_application (applicationId),
  KEY idx_ext_audit_created (createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ext_idempotency_keys (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  applicationId INT UNSIGNED NOT NULL,
  keyHash VARCHAR(64) NOT NULL,
  requestHash VARCHAR(64) NOT NULL,
  responseStatus INT UNSIGNED NOT NULL,
  responseBodyJson LONGTEXT NOT NULL,
  expiresAt DATETIME NOT NULL,
  createdAt DATETIME NULL,
  updatedAt DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_idempotency_application_key (applicationId, keyHash),
  KEY idx_ext_idempotency_expiry (expiresAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
