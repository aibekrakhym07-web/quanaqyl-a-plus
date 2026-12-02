-- Streak freezes (prompt 2, item 8): one row per frozen day.
CREATE TABLE `freezes` (
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`added_by` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `day`)
);
