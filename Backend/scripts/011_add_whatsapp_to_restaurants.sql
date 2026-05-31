-- Migración manual: Añadir campos de credenciales de WhatsApp a la tabla restaurants
-- Ejecutar en SQL*Plus o SQL Developer

ALTER TABLE restaurants ADD whatsapp_phone_number_id VARCHAR2(100);
ALTER TABLE restaurants ADD whatsapp_access_token VARCHAR2(500);

-- Si se requiere asegurar que los cambios se hagan persistentes (dependiendo del cliente):
-- COMMIT;
