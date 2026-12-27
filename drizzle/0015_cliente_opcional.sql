ALTER TABLE "facturas" ALTER COLUMN "cliente_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ALTER COLUMN "cliente_identificacion" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ALTER COLUMN "cliente_telefono" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ALTER COLUMN "cliente_direccion" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ALTER COLUMN "cliente_sector" DROP NOT NULL;