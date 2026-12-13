# Publicar Courtline en AWS Amplify Gen 2

Necesitas una cuenta de AWS, acceso al repositorio de GitHub y una región de AWS donde crear el torneo. Amplify aprovisiona los servicios en tu cuenta, donde se aplican sus tarifas. Para publicar el sitio puedes usar la consola de AWS desde el navegador.

## Iniciar sesión desde tu equipo

Si quieres que el despliegue se haga desde este equipo, abre una terminal y ejecuta lo siguiente con AWS CLI v2.32 o posterior.

```sh
aws login --profile courtline
aws sts get-caller-identity --profile courtline
```

Elige la región donde quieres publicar el torneo. Completa el inicio de sesión en el navegador con la identidad de despliegue y vuelve a la terminal. El segundo comando muestra la cuenta y la identidad activas. Para el acceso por consola con un usuario o rol de IAM, AWS indica que se necesita el permiso de inicio de sesión local de la política `SignInLocalDevelopmentAccess`. [Inicio de sesión con la consola de AWS](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html)

Si tu organización usa **IAM Identity Center**, configura el perfil con `aws configure sso --profile courtline`. El asistente solicita la URL del portal y la región de Identity Center. Selecciona la cuenta y el rol de despliegue. Para renovar la sesión usa `aws sso login --profile courtline` y comprueba la identidad con el comando de STS de arriba. [Inicio de sesión con IAM Identity Center](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html)

## 1. Conectar GitHub y desplegar

1. Abre **AWS Amplify** en la región elegida y selecciona **Create new app**. Elige GitHub, autoriza el acceso a `kevintech/tennis-tournament` y selecciona la rama `main`.
2. Usa la configuración del repositorio para una aplicación **Gen 2 full-stack**. El directorio raíz es el del repositorio. El archivo `amplify.yml` ya define la instalación de dependencias, la compilación del backend y la publicación del frontend en `dist/`. Usa la imagen Amazon Linux 2023 con Node.js 22.15 o posterior de la serie 22.
3. Permite que Amplify cree el rol de servicio para desplegar el backend, o selecciona un rol de despliegue con la política `AmplifyBackendDeployFullAccess`. [Permisos para despliegues de rama](https://docs.amplify.aws/react/reference/iam-policy/)
4. Selecciona **Save and deploy**. Espera a que termine el despliegue de `main` y abre la URL HTTPS de esa rama. Deberías ver el acceso del organizador. Los próximos cambios que envíes a la rama activarán nuevos despliegues si mantienes habilitada la compilación automática.

El backend crea Cognito, API Gateway, Lambda y DynamoDB. El proceso genera `amplify_outputs.json` con la configuración de la rama. Si la compilación se detiene porque falta este archivo, revisa primero los registros de la fase de backend y los permisos del rol.

## 2. Crear la cuenta del organizador

1. Localiza el **user pool** de Cognito que creó esta rama. Puedes identificarlo mediante `auth.user_pool_id` en los archivos de configuración de la rama.
2. En **Amazon Cognito → User pools**, abre ese pool y crea un usuario con el correo del organizador. Selecciona el envío de la invitación por correo con contraseña temporal.
3. Añade el usuario al grupo **Organizers**, respetando las mayúsculas. Abre Courtline, inicia sesión con la contraseña temporal y establece la definitiva.
4. Para crear un torneo desde cero, abre **Torneos**, elige **Nuevo torneo** y guarda un borrador mientras preparas los grupos.

### Elegir el deporte y la modalidad

En **Formato de los partidos**, elige tenis o pickleball para individuales o dobles, o pádel para dobles. Escribe un jugador o una pareja fija por línea, por ejemplo `Alex / Sam`. Cada pareja ocupa una plaza y permanece unida durante todo el torneo.

En tenis y pádel se registran los juegos de cada set. En pickleball se registran los puntos de cada juego a 11, 15 o 21, con dos de ventaja. Puedes elegir un set o juego único o el mejor de tres. Revisa la lista y el formato antes de iniciar el torneo, ya que después quedan fijos. Los torneos anteriores siguen siendo de tenis individual.

## 3. Cargar el borrador del Torneo del Pavo

Este paso es opcional. La lista de jugadores está en el archivo local `imports/torneo-del-pavo.json` del equipo donde se preparó el torneo. En otro equipo, copia ese archivo a la misma ruta dentro del proyecto. Git lo ignora para que el listado no se publique en GitHub.

1. En **CloudFormation**, localiza la pila de la aplicación y la rama desplegada. En sus recursos, abre la pila anidada de la API del torneo (`tournament-api`) y localiza el recurso `AWS::DynamoDB::Table` cuyo ID lógico empieza por `Events`. Copia su **Physical ID**. También puedes comprobar el nombre en la variable `EVENTS_TABLE` de la función Lambda de esa rama.
2. En el equipo que tiene el borrador, usa Node.js 22.15 o posterior, instala las dependencias y configura un perfil de AWS con permiso `dynamodb:PutItem` sobre esa tabla. Sustituye los tres valores de ejemplo antes de ejecutar el comando desde la raíz del proyecto.

   ```sh
   npm ci
   AWS_PROFILE=mi-perfil AWS_REGION=mi-region node scripts/import-pavo.mjs 'nombre-fisico-de-la-tabla'
   ```

3. Abre **Torneos** en la cuenta del organizador y selecciona **Torneo del Pavo**. Comprueba los 27 jugadores, los siete grupos, el orden para desempates y las reglas antes de iniciar el torneo. El importador conserva el borrador o los resultados existentes si se ejecuta una segunda vez. El formato disponible genera un único cuadro eliminatorio.

## 4. Comprobar el marcador y el idioma

Inicia un torneo de prueba y usa el botón para compartir el marcador. Abre el enlace en una ventana privada o en otro teléfono. Podrás ver la clasificación sin iniciar sesión. Registra un resultado desde la cuenta del organizador y actualiza el marcador público para comprobar el cambio.

Con la selección automática, Courtline usa el primer idioma compatible de la lista de preferencias del dispositivo. Admite español e inglés y usa español si no hay coincidencias. Puedes elegir **Español** o **English** en el menú lateral o en la ventana de inicio de sesión. La elección se guarda en ese navegador. Elige la opción del dispositivo para volver al modo automático.
