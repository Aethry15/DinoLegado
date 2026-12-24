-- El vendedor cobra aunque el ganador no tenga sitio para recoger lo que compró.
ALTER TABLE "Offer" ADD COLUMN "sellerPaidAt" TIMESTAMPTZ(3);
