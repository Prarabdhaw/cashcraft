-- MySQL 8.x, TiDB Cloud (v7.6+) and MariaDB 10.6+
CREATE TABLE IF NOT EXISTS users (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  google_sub  VARCHAR(64)     NOT NULL,
  email       VARCHAR(255)    NOT NULL,
  name        VARCHAR(255)    NOT NULL,
  avatar_url  VARCHAR(1024)   NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_google_sub (google_sub)
) DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transactions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  type            ENUM('income','expense') NOT NULL,
  amount          DECIMAL(12,2)   NOT NULL,
  category        VARCHAR(32)     NOT NULL,
  payment_method  VARCHAR(32)     NULL,
  txn_date        DATE            NOT NULL,
  notes           VARCHAR(500)    NULL,
  recurrence_hint ENUM('one-time','daily','weekly','monthly') NOT NULL DEFAULT 'one-time',
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tx_user_date (user_id, txn_date),
  KEY idx_tx_user_type_date (user_id, type, txn_date),
  KEY idx_tx_user_category_date (user_id, category, txn_date),
  CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_tx_amount CHECK (amount > 0)
) DEFAULT CHARSET=utf8mb4;
