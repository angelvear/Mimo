# Adopciones en Mimo

Entra en /adoptar.html con una cuenta personal. No se necesita un perfil de mascota. Las fichas de demostración no reciben solicitudes. Las preferencias de la cuenta de prueba duran solo en esa pestaña.

Cualquier cuenta personal puede solicitar adopciones y publicar desde Dar en adopción como particular o casa de acogida, sin verificación previa. Mis fichas permite gestionar los anuncios. Solicitudes distingue las recibidas de las enviadas. La verificación solo se exige para publicar en nombre de una protectora y aparecer en el directorio.

## Operación local

La administración se realiza desde el equipo con acceso a Docker. Comprueba fuera de la aplicación que la entidad existe y que la persona tiene autorización para representarla antes de aprobarla. La inscripción por sí sola no acredita a la protectora. Usa el UUID de la entidad para verificar o suspender y el de la ficha para ocultar.

```powershell
./administrar-adopciones.ps1 -Accion Pendientes
./administrar-adopciones.ps1 -Accion Verificar -Id <UUID>
./administrar-adopciones.ps1 -Accion Suspender -Id <UUID>
./administrar-adopciones.ps1 -Accion Denuncias
./administrar-adopciones.ps1 -Accion Ocultar -Id <UUID>
```

Actualiza la página tras la aprobación para publicar como protectora. Usa una segunda cuenta personal para probar las solicitudes. El solicitante declara ser mayor de edad y confirma el envío de sus respuestas. El chat se habilita con Match o para aclarar información. Retirar una solicitud elimina su conversación. El chat se actualiza al abrirlo, al enviar un mensaje y al pulsar Actualizar.

La compatibilidad ordena resultados con pesos ajustables en js/adoptar.js. Es orientativa. Solo se indica el municipio. No se calcula distancia ni se realizan verificaciones documentales automáticas.

Este entorno de desarrollo tiene cuentas compartidas. No introduzcas datos personales reales en ellas. Antes de publicar en Internet, desactiva el Google de demostración y las cuentas compartidas, revisa el tratamiento de los datos personales, las fotos públicas y su conservación. Eliminar una ficha no elimina el fichero de imagen del almacenamiento.

## Galería

Al crear una ficha o desde Mis fichas → Editar galería, selecciona hasta 10 archivos. La portada debe ser una foto. Se admiten JPG, PNG y WebP de hasta 10 MB y MP4 o WebM de hasta 50 MB. El límite conjunto de archivos nuevos es de 200 MB por envío. La reproducción depende de los códecs del navegador. Los archivos tienen URL públicas. Retirarlos de una ficha no elimina el fichero almacenado.
