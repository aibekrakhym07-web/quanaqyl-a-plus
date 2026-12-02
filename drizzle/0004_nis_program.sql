-- NIS program tasks, diagnostics and daily blocks with hearts (prompt 2, items 2-6).
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`grade` integer NOT NULL,
	`section` text NOT NULL,
	`topic_ru` text NOT NULL,
	`topic_kk` text NOT NULL,
	`objective` text DEFAULT '' NOT NULL,
	`kind` text NOT NULL,
	`stem_ru` text NOT NULL,
	`stem_kk` text NOT NULL,
	`answer` real NOT NULL,
	`tolerance` real DEFAULT 0.01 NOT NULL,
	`unit` text DEFAULT '' NOT NULL,
	`solution_ru` text DEFAULT '' NOT NULL,
	`solution_kk` text DEFAULT '' NOT NULL,
	`video_url` text DEFAULT '' NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tasks_section_kind_idx` ON `tasks` (`section`, `kind`);
--> statement-breakpoint
CREATE TABLE `runs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`section` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`state` text NOT NULL,
	`initial_count` integer NOT NULL,
	`total_count` integer NOT NULL,
	`correct_count` integer DEFAULT 0 NOT NULL,
	`answer_count` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `runs_user_idx` ON `runs` (`user_id`, `status`);
--> statement-breakpoint
CREATE TABLE `run_answers` (
	`run_id` text NOT NULL,
	`seq` integer NOT NULL,
	`user_id` text NOT NULL,
	`task_id` text NOT NULL,
	`section` text NOT NULL,
	`kind` text NOT NULL,
	`value` text NOT NULL,
	`correct` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`run_id`, `seq`)
);
--> statement-breakpoint
CREATE INDEX `run_answers_user_kind_idx` ON `run_answers` (`user_id`, `kind`);
