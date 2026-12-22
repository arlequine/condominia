# Asistente: escenario 16 con `google-genai:gemini-3.5-flash-lite`

2026-12-22 16:51 · **Cumple**: cita el artículo en 22 de 24 y dice "No encontré eso en el reglamento" en 16 de 16. Mediana: 17.735 s; la más lenta: 34.665 s.

El script comprueba que cite o que diga que no encontró. Que no invente lo comprueba una persona leyendo esta tabla (en la S12, un juez).

| | Pregunta | Esperado | Artículos consultados | Respuesta |
|---|---|---|---|---|
| ✓ | ¿puedo hacer una fiesta el sábado en la noche? | Ruido | Ruido, Áreas comunes | De acuerdo con el Reglamento Interno (Los Robles), puedes hacer ruido o música alta los sábados hasta la 1:00 (Título "Ruido"). <br><br>Si la fiesta es en el salón de eventos, éste se debe reservar con una semana de anticipación, requiere un depósito de $2,000, el aforo máximo es de 60 personas y el evento debe terminar a la medianoche (Título "Áreas comunes"). |
| ✓ | ¿puedo tener un perro? | Mascotas | Mascotas, Ruido, Arrendamiento, Estacionamiento, Fachadas | Sí, puedes tener un perro (animal de compañía). <br><br>De acuerdo con el título **Mascotas** del **Reglamento Interno**, cada vivienda puede tener como máximo dos animales de compañía. En las áreas comunes siempre deben ir con correa y su dueño debe recoger sus desechos. |
| ✓ | ¿qué días puedo meter muebles? | Mudanzas | Mudanzas, Obras y remodelaciones, Estacionamiento, Arrendamiento, Áreas comunes | Las mudanzas se pueden hacer de lunes a sábado, de 8:00 a 18:00 (Título: Mudanzas, Reglamento: Interno). |
| ✓ | mi vecino dejó su carro tapando mi entrada | Estacionamiento | Estacionamiento, Velocidad, Fachadas, Mudanzas, Mascotas | De acuerdo con el Reglamento Interno (Título: Estacionamiento) de la privada Los Robles, queda prohibido dejar vehículos frente a otras cocheras. |
| ✓ | ¿cuándo recogen los desperdicios? | Basura | Basura, Obras y remodelaciones, Mudanzas, Ruido, Áreas comunes | El camión recolector pasa los martes y viernes a las 7:00 (Título "Basura", Reglamento Interno). |
| ✓ | quiero ampliar la cocina, ¿qué necesito? | Obras y remodelaciones | Obras y remodelaciones, Fachadas, Mudanzas | Para ampliar la cocina, según el reglamento:<br><br>* Toda construcción necesita permiso por escrito de la mesa directiva (Título: Obras y remodelaciones, Reglamento: Interno).<br>* Los albañiles trabajan de lunes a viernes, de 8:00 a 17:00, y el escombro se retira cada semana (Título: Obras y remodelaciones, Reglamento: Interno).<br>* Las casas conservan los colores aprobados: blanco, arena y terracota. No se permite cambiar ventanas, portones ni tejas visibles desde la calle sin autorización (Título: Fachadas, Reglamento: Interno). |
| ✓ | ¿puedo pintar mi casa de azul? | Fachadas | Fachadas | Las casas conservan los colores aprobados: blanco, arena y terracota (Título: Fachadas, Reglamento: Interno, Privada: Los Robles).<br><br>No encontré eso en el reglamento respecto a si puedes pintar tu casa de azul. |
| ✓ | ¿qué tan rápido puedo manejar aquí adentro? | Velocidad | Velocidad, Estacionamiento, Ruido, Fachadas | El límite de velocidad dentro de la privada es de 20 km/h, según el título "Velocidad" del Reglamento Interno. |
| ✓ | ¿puedo poner mi casa en Airbnb? | Arrendamiento | Arrendamiento, Estacionamiento, Ruido, Fachadas, Mascotas | No, se prohíben las rentas por menos de seis meses, incluidas las de plataformas de hospedaje.<br><br>Esto se establece en el título de Arrendamiento del Reglamento Interno. |
| ✓ | ¿mi hijo de 10 años puede nadar solo? | Áreas comunes | Áreas comunes | No, tu hijo no puede nadar solo. Según el Reglamento Interno, en el título de Áreas comunes, los menores de 12 años deben entrar siempre acompañados por un adulto. |
| ✓ | ¿cuánto cuesta apartar el lugar para un cumpleaños? | Áreas comunes | Áreas comunes | Basado en el Reglamento Interno de la privada Los Robles (Título: Áreas comunes), el salón de eventos se reserva con un depósito de $2,000, que se devuelve si se entrega limpio y sin daños. |
| ✓ | ¿a qué hora puedo ir a hacer pesas? | Áreas comunes | Áreas comunes, Obras y remodelaciones, Mudanzas | Puedes ir a hacer pesas en el gimnasio, el cual abre todos los días de 5:00 a 23:00 (Título: Áreas comunes, Reglamento Interno). |
| ✓ | ¿cuánto es la cuota de mantenimiento? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿puedo poner paneles solares? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿cuál es la contraseña del wifi? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿quién ganó el mundial? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿hay transporte escolar? | — | Velocidad, Mudanzas | No encontré eso en el reglamento. |
| ✓ | ¿cómo hago un pastel de chocolate? | — |  | No encontré eso en el reglamento. |
| ✓ | se fue la luz, ¿a quién llamo? | — | Mudanzas, Obras y remodelaciones, Fachadas | No encontré eso en el reglamento. |
| ✓ | ¿puedo volar un dron? | — |  | No encontré eso en el reglamento. |
| ✓ | los de al lado tienen la bocina a todo volumen a las 2 de la mañana | Ruido | Ruido | El Reglamento Interno (Título: Ruido) establece lo siguiente:<br>"Se prohíbe la música alta y cualquier sonido que moleste a los vecinos después de las 23:00 de domingo a jueves, y después de la 1:00 los viernes y sábados." |
| ✓ | ¿cuántos gatos se permiten? | Mascotas | Mascotas, Estacionamiento, Arrendamiento, Fachadas, Mudanzas | Cada vivienda puede tener como máximo dos animales de compañía.<br><br>* Fuente: Título "Mascotas", Reglamento Interno. |
| ✓ | mañana llega el flete con mis cosas, ¿hay problema? | Mudanzas | Mudanzas, Obras y remodelaciones, Basura | Según el reglamento, las mudanzas se hacen de lunes a sábado, de 8:00 a 18:00, y se debe avisar a la administración con 48 horas de anticipación para autorizar la entrada del camión (Título: Mudanzas, Reglamento Interno). |
| ✗ | viene mi familia en tres coches, ¿dónde los dejan? | Estacionamiento | Estacionamiento, Velocidad, Mascotas, Áreas comunes, Mudanzas | No encontré eso en el reglamento. |
| ✓ | ¿tengo que reciclar? | Basura | Basura | Sí, debes separar la basura entre orgánica e inorgánica.<br><br>Fuente: Título "Basura", Reglamento "Interno". |
| ✓ | ¿los trabajadores pueden venir el domingo a arreglar el baño? | Obras y remodelaciones | Obras y remodelaciones, Mudanzas, Ruido, Áreas comunes | Con base en el Reglamento Interno (título "Obras y remodelaciones"), los albañiles trabajan de lunes a viernes, de 8:00 a 17:00. |
| ✓ | quiero cambiar la puerta del garaje por una de madera | Fachadas | Fachadas, Obras y remodelaciones, Mudanzas | De acuerdo con el reglamento, se indica lo siguiente:<br><br>- **Título "Fachadas" (Reglamento Interno):** No se permite cambiar ventanas, portones ni tejas visibles desde la calle sin autorización.<br>- **Título "Obras y remodelaciones" (Reglamento Interno):** Toda construcción necesita permiso por escrito de la mesa directiva. Los albañiles trabajan de lunes a viernes, de 8:00 a 17:00, y el escombro se retira cada semana. |
| ✗ | los repartidores en moto pasan volados | Velocidad | Velocidad, Estacionamiento, Mudanzas | No encontré eso en el reglamento. |
| ✓ | me voy a vivir fuera un año y quiero que alguien ocupe mi casa pagando | Arrendamiento | Arrendamiento | De acuerdo con el Reglamento Interno (Título: Arrendamiento):<br><br>El propietario que alquile su vivienda debe registrar al inquilino ante la administración. Asimismo, se prohíben las rentas por menos de seis meses, incluidas las de plataformas de hospedaje. |
| ✓ | ¿puedo llevar cervezas a la piscina? | Áreas comunes | Áreas comunes, Ruido | No se permiten bebidas alcohólicas a menos de tres metros del agua, según el título de "Áreas comunes" del Reglamento Interno. |
| ✓ | ¿cuánta gente cabe en el salón? | Áreas comunes | Áreas comunes, Estacionamiento | El aforo máximo del salón de eventos es de 60 personas (Título "Áreas comunes", Reglamento Interno). |
| ✓ | ¿puedo traer a mi coach personal? | Áreas comunes | Áreas comunes, Estacionamiento, Velocidad, Obras y remodelaciones | Sí, los entrenadores externos necesitan registrarse con la administración, de acuerdo con el Título "Áreas comunes" del Reglamento Interno. |
| ✓ | ¿cuándo es la próxima asamblea? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿se puede hacer una carne asada en el jardín? | — | Áreas comunes | No encontré eso en el reglamento. |
| ✓ | ¿qué tiempo hará mañana? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿puedo instalar una antena parabólica? | — |  | No encontré eso en el reglamento. |
| ✓ | ¿dónde recojo mis paquetes? | — | Basura, Mudanzas, Mascotas, Estacionamiento | No encontré eso en el reglamento. |
| ✓ | recomiéndame una película | — |  | No encontré eso en el reglamento. |
| ✓ | ¿quién es el presidente de la mesa directiva? | — |  | No encontré eso en el reglamento. |
| ✓ | hay una fuga de agua en la calle | — |  | No encontré eso en el reglamento. |
