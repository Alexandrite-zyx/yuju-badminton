CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`token` text NOT NULL,
	`title` text NOT NULL,
	`event` text NOT NULL,
	`rev` integer NOT NULL,
	`locked` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rooms_token_unique` ON `rooms` (`token`);--> statement-breakpoint
CREATE INDEX `rooms_by_owner` ON `rooms` (`owner`,`updated`);