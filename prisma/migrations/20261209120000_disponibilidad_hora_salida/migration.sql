-- Hora de salida opcional del transportista ("HH:MM", hora Argentina).
-- Solo informativa: la vigencia de la disponibilidad no cambia.

ALTER TABLE "DisponibilidadTransportista"
  ADD COLUMN "horaSalida" TEXT;
