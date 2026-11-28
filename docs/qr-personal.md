# QR personal y escaneo

- En Mis puntos, el cliente muestra su QR personal. Contiene el mismo código de identificación ya disponible por escrito; no contiene correo, contraseña, JWT ni datos económicos.
- En Acreditar consumo, Escanear QR personal del cliente consulta la cuenta mediante el RPC autorizado existente. El operador todavía debe ingresar el importe pagado y confirmar la acreditación.
- En Validar recompensa, el escáner lee exclusivamente comprobantes de descuento. La consulta y la confirmación de uso siguen siendo operaciones separadas, verificadas por Supabase.
- Se rechazan enlaces de otros dominios/comercios, parámetros adicionales y el tipo de QR equivocado. Los enlaces leídos nunca se ejecutan ni abren automáticamente.
- Cámara: requiere HTTPS y permiso del navegador; solicita video, nunca audio. El stream se detiene al leer, cerrar, deshabilitar, ocultar la página o desmontar el componente. Las solicitudes canceladas no reactivan una cámara tardía.
- El lector jsQR funciona sin BarcodeDetector. Como alternativa puede ingresarse el código manualmente o seleccionarse un comprobante desde la bandeja. Los fotogramas no se envían a servicios externos.

## Verificación

La suite customer-qr genera matrices QR reales y comprueba su lectura desde píxeles, la separación de tipos, el aislamiento de origen/comercio y errores de cámara. Las suites económicas conservan las comprobaciones de permisos, respuestas inciertas e idempotencia.

Se necesita una prueba adicional en el teléfono real para confirmar sus permisos y cámara; una prueba de decodificación no sustituye esa verificación. No se aplican migraciones ni se acreditan consumos de prueba en producción.
