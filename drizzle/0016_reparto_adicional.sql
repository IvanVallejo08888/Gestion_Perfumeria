ALTER TABLE "factura_items" ADD COLUMN "precio_lista" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "factura_items" ADD COLUMN "adicional_unitario" integer DEFAULT 0 NOT NULL;