-- UBICACIÓN EXACTA DE ENTREGA (mapa de Google en el chat del cliente).
-- Ejecutar una vez después de 01–10. Idempotente; no borra datos.
-- Las simulaciones ya abiertas reciben las columnas al usarse (lib/db.js).
ALTER TABLE public.direcciones_entrega
  ADD COLUMN IF NOT EXISTS lat double precision,
  ADD COLUMN IF NOT EXISTS lng double precision,
  ADD COLUMN IF NOT EXISTS place_id text;
SELECT 'Ubicación de entrega preparada' AS estado;
