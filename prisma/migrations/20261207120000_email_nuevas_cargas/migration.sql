-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailNuevasCargas" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "ultimoEmailNuevaCargaEn" TIMESTAMP(3);
