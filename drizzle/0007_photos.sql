-- Profile photos without R2: the browser shrinks the photo to 256x256 JPEG (~20-40 KB),
-- the Worker keeps it here as base64. profiles.photo_key = 'd1' marks that a photo exists.
CREATE TABLE `photos` (
	`user_id` text PRIMARY KEY NOT NULL,
	`mime` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
-- Old R2 keys point to files this deploy cannot read.
UPDATE `profiles` SET `photo_key` = NULL WHERE `photo_key` IS NOT NULL AND `photo_key` != 'd1';
