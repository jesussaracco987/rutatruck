-- Hora de carga opcional que fija quien publica, y hora que propone el
-- transportista al postularse ("HH:MM", hora Argentina). Solo informativas.

ALTER TABLE "Carga" ADD COLUMN "horaCarga" TEXT;
ALTER TABLE "Postulacion" ADD COLUMN "horaPropuesta" TEXT;

-- Avisos automáticos en el chat (viaje terminado, oferta actualizada, entrega
-- confirmada). Se muestran centrados, no como mensaje de una persona.
ALTER TABLE "Mensaje" ADD COLUMN "sistema" BOOLEAN NOT NULL DEFAULT false;
