CREATE TABLE `booking_sessions` (
	`session_id` text PRIMARY KEY NOT NULL,
	`offer_id` text NOT NULL,
	`prebook_id` text,
	`transaction_id` text,
	`secret_key` text,
	`verified_price` real,
	`currency` text,
	`status` text DEFAULT 'SEARCHING' NOT NULL,
	`stripe_confirmed` integer DEFAULT false NOT NULL,
	`passenger_payload` text,
	`last_error` text,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bs_transaction_idx` ON `booking_sessions` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `bs_status_idx` ON `booking_sessions` (`status`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`booking_id` text NOT NULL,
	`booking_ref` text,
	`status` text NOT NULL,
	`total_charged` real,
	`currency` text,
	`contact_email` text,
	`provider_payload` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bk_ref_idx` ON `bookings` (`booking_ref`);--> statement-breakpoint
CREATE INDEX `bk_email_idx` ON `bookings` (`contact_email`);