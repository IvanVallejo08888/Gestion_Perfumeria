-- Custom SQL migration file, put your code below! --
-- Ítems vendidos ANTES del reparto del costo adicional: su precio de lista es el mismo precio
-- que se cobró (el adicional iba aparte, en facturas.adicional) y no se les sumó nada por unidad.
-- Solo toca filas que aún no tienen precio de lista (las nuevas siempre lo traen): se puede repetir sin daño.
UPDATE "factura_items" SET "precio_lista" = "precio_unitario", "adicional_unitario" = 0 WHERE "precio_lista" = 0;
