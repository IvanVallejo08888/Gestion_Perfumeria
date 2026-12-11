ALTER TABLE "clientes" ADD COLUMN "empresa" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "empresa_busqueda" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "facturas" ADD COLUMN "cliente_empresa" text;