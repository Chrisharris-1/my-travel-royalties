ALTER TABLE `booking_sessions` ADD `product` text DEFAULT 'flight' NOT NULL;--> statement-breakpoint
ALTER TABLE `booking_sessions` ADD `addons` text;