-- Incremental SQL migration: Manufacturing Date & User Profile Online/Offline Presence
-- Run in cPanel -> phpMyAdmin -> select your database -> SQL / Import

ALTER TABLE `products`
  ADD COLUMN `manufacturing_date` date DEFAULT NULL AFTER `batch_number`;

ALTER TABLE `users`
  ADD COLUMN `is_online` tinyint(1) NOT NULL DEFAULT 0 AFTER `is_active`,
  ADD COLUMN `last_seen_at` timestamp NULL DEFAULT NULL AFTER `is_online`;

INSERT IGNORE INTO `migrations` (`migration`, `batch`) VALUES
('2026_12_23_000002_add_mfg_date_and_user_profile_presence', 3);
