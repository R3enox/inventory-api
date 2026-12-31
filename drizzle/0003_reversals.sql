ALTER TABLE `movements` ADD `reverses_id` integer REFERENCES movements(id);--> statement-breakpoint
CREATE UNIQUE INDEX `movements_reverses_id_unique` ON `movements` (`reverses_id`);