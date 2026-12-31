# Mimo · Entrega de datos de adopción

## Contrato de integración

Base /api/adoptions. Usar Authorization Bearer con el JWT de sesión y Content-Type application/json para cuerpos JSON. Los métodos siguientes devuelven 200 en éxito.

### GET y PUT /adopter-profile

GET devuelve el objeto de abajo. PUT recibe y devuelve ese mismo formato plano. Solo se usa la identidad de sesión. Las cuentas demo no pueden gestionar el perfil.

```json
{"fullName":"Ana Ruiz","documentId":"12345678Z","phone":"+34 612345678","email":"ana@example.org","address":"Calle Sol 1","city":"Madrid","postalCode":"28001","notes":"Tarde"}
```

PUT sustituye el perfil completo. Enviar los ocho campos para conservar valores. Omitido, null o blanco equivale a cadena vacía tras recortar extremos. Sin email explícito se devuelve el de users.email. users carece de nombre humano, así que fullName se devuelve vacío si falta. No se infiere del correo ni de la mascota. Un objeto vacío elimina la fila y mantiene el correo de cuenta como valor predeterminado.

Todos los campos son cadenas opcionales. Límites de fullName 150, email 255 con @Email, address 250, city 100, notes 1000. documentId de 5 a 32 y postalCode de 3 a 12 caracteres alfanuméricos ASCII con espacios o guiones interiores. phone máximo 25 caracteres con 6 a 15 dígitos, + inicial opcional, espacios, paréntesis o guiones antes de los dígitos. Se valida formato, no autenticidad.

### POST /{adoptionId}/request

Respuesta vacía. Se mantiene el cuestionario previo PUT /profile y sus requisitos. El bloque opcional se guarda en la misma transacción solo si se crea la solicitud. Omitirlo o enviar null conserva el perfil. No incluirlo en answers, message ni en el chat, que se comparten por separado.

```json
{"adult":true,"message":"Hola","adopterData":{"fullName":"Ana Ruiz","documentId":"12345678Z","phone":"+34 612345678","email":"ana@example.org","address":"Calle Sol 1","city":"Madrid","postalCode":"28001","notes":"Tarde"}}
```

### GET /requests y PUT /requests/{requestId}?status=Match

GET devuelve un array de solicitudes propias y recibidas. PUT sin cuerpo solo lo hace el autor de la ficha activa y devuelve una sola fila actualizada. Usar id de la solicitud, no adoption_id. Los valores admitidos del parámetro son Match, Más información y Descartada, codificados con encodeURIComponent. La respuesta de aceptación tiene esta forma.

```json
{"name":"Luna","photo":"/foto","id":"eae9c244-8c6b-4698-a431-796125282290","status":"Match","message":"Hola","profile":"{\"allowed\":true,\"space\":true}","adoption_id":"4ed05ed9-2f4d-4479-a5d3-ee277fa31c49","incoming":true,"hasAdopterPaperworkData":true,"adopterData":{"fullName":"Ana Ruiz","documentId":"12345678Z","phone":"+34 612345678","email":"ana@example.org","address":"Calle Sol 1","city":"Madrid","postalCode":"28001","notes":"Tarde"}}
```

incoming es true para el autor y false para el adoptante. profile sigue siendo texto JSON del cuestionario. hasAdopterPaperworkData indica que hay algún dato guardado explícitamente, sin garantizar que esté completo. El email predeterminado por sí solo no activa el indicador. En Pendiente, Más información, Descartada y Adoptado sin Match acreditado, la misma fila tiene "adopterData":null. Mostrar el panel solo si hay objeto. El chat ya se habilita en Más información y Match. No se crean mensajes automáticos.

### GET y PUT /requests/{requestId}/paperwork

GET devuelve el mismo objeto plano de ocho campos que GET /adopter-profile para los dos participantes autorizados, incluso si solo hay correo. PUT requiere al adoptante de esa solicitud aceptada y tiene el mismo cuerpo y respuesta que PUT /adopter-profile. Tras guardar basta repetir GET o recargar /requests. No hay difusión push.

Avisar antes de solicitar y al editar de que Aceptar crea un Match y comparte inmediatamente los datos, aunque la adopción aún no sea definitiva. Todas las solicitudes autorizadas, incluidas las cerradas con Match, consultan el mismo perfil actualizado. Retirar la solicitud con DELETE /requests/{requestId} elimina ese acceso.

## Persistencia y control de acceso

Flyway V10 idempotente añade adopter_paperwork(user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data JSONB NOT NULL de tipo objeto) y adoption_requests.matched_at_close BOOLEAN NOT NULL DEFAULT false. El JSON queda separado de adopter_profiles.answers y adoption_requests.profile. No se añade cifrado de campo. Restringir el acceso directo a la BD y copias de seguridad.

La consulta SQL limita las filas al solicitante o al propietario de una ficha activa, independientemente de publisher. CASE solo entrega datos en Match o Adoptado con matched_at_close. Ambos mecanismos de cierre masivo preservan la prueba de Match. Las solicitudes antiguas en Match reciben los datos disponibles. Las antiguas ya cerradas en Adoptado son indistinguibles de las descartadas o pendientes al cierre y quedan protegidas. Descartar o pedir más información revoca la lectura.

401 sin sesión, 400 por validación, 403 al consultar o modificar papeleo sin permiso o sin aceptación, también si la solicitud no existe. 403 para decisiones ajenas. 409 para transiciones incompatibles del propietario y conflictos al solicitar. El manejador de validación devuelve {"error":"mensaje"}.

## Archivos

Modificados
- C:\Users\angel\orca\projects\Home\petgram\pom.xml
- C:\Users\angel\orca\projects\Home\petgram\src\main\java\com\petgram\controller\AdoptionController.java

Creados
- C:\Users\angel\orca\projects\Home\petgram\src\main\java\com\petgram\controller\AdopterData.java
- C:\Users\angel\orca\projects\Home\petgram\src\main\resources\db\migration\V10__adoption_paperwork.sql
- C:\Users\angel\orca\projects\Home\petgram\src\test\java\com\petgram\controller\AdoptionPaperworkTest.java
- C:\Users\angel\orca\projects\Home\petgram\src\test\resources\docker-java.properties
- C:\Users\angel\orca\projects\Home\petgram\ADOPTION_PAPERWORK.md

## Verificación

mvn test · BUILD SUCCESS · Total time: 19.402 s
Tests run: 11, Failures: 0, Errors: 0, Skipped: 0

8 pruebas existentes y 3 nuevas con MockMvc, JWT, Testcontainers, PostgreSQL 16 y Flyway V1–V10. Docker API 1.44 configurada solo en tests. Sin Docker se omiten las tres de integración. No se aplicaron migraciones al entorno en uso ni se cambió el frontend.