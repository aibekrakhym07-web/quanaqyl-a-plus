-- Nightly share of Kyōmei (prompt 2, item 7): one row per settled day.
CREATE TABLE `settlements` (
	`day` text PRIMARY KEY NOT NULL,
	`students` integer NOT NULL,
	`finishers` integer NOT NULL,
	`share` integer NOT NULL,
	`created_at` integer NOT NULL
);
