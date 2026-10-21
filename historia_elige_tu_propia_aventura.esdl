[ENCUESTA]
titulo: El Susurro del Santuario Astral: Crónicas del Umbral
descripcion: Una aventura interactiva donde cada decisión moldea tu destino, devela pasajes secretos y despierta el antiguo poder del Santuario.
categoria: entretenimiento
estado: active
visibilidad: public
gracias: ¡Has completado tu travesía! El Santuario Astral recordará por siempre tus elecciones en el tapiz del tiempo.
progreso: si
editable: no
login: no
quiz: no

[PREGUNTAS]

# ============================================================
# NIVEL 1: EL UMBRAL Y LA ENCRUCIJADA INICIAL
# ============================================================

Q: Llegas al Portal de las Tres Eras. La niebla plateada cubre los caminos y una brisa mágica te envuelve. ¿Hacia dónde decides adentrarte?
tipo: una opcion
opciones: El Sendero de los Jardines Celestiales | La Escalinata de la Torre del Viento | Las Catacumbas del Fuego Primordial
obligatoria: si
descripcion: Tu primera gran elección determinará el reino y los misterios que descubrirás.

# ============================================================
# RAMA 1: EL SENDERO DE LOS JARDINES CELESTIALES
# ============================================================

Q: Te internas entre orquídeas fosforescentes y flores de cristal. En un claro encuentras a una criatura feérica herida junto a una fuente sagrada. ¿Qué decides hacer?
tipo: una opcion
opciones: Curar a la criatura con tu bálsamo de viaje | Pedirle respetuosamente un pétalo de la flor sagrada | Seguir de largo con sigilo sin perturbar el lugar
obligatoria: si
condicion: P1 = "El Sendero de los Jardines Celestiales"
descripcion: La criatura parece notar tu presencia mientras la luz del jardín oscila suavemente.

Q: La criatura sana al instante y revolotea a tu alrededor dejándote una bendición de rocío estelar. ¿Aceptas convertirte en Guardián Protector de los Bosques Ocultos?
tipo: si_no
obligatoria: si
condicion: P2 = "Curar a la criatura con tu bálsamo de viaje"
descripcion: Un juramento feérico une tu espíritu a la naturaleza del santuario para siempre.

Q: La flor sagrada responde a tus palabras vibrando en notas armónicas. Ajusta la frecuencia mística para sintonizar su néctar estelar.
tipo: deslizable
min: 1
max: 10
paso: 1
etiqueta_izq: Tono Suave (1)
etiqueta_der: Tono Cósmico (10)
obligatoria: si
condicion: P2 = "Pedirle respetuosamente un pétalo de la flor sagrada"
descripcion: Regula la vibración de tu canto o energía mental.

Q: Tu cautela te evita peligros inmediatos, pero unas raíces vivientes bloquean el paso hacia adelante. ¿Cómo intentas franquearlas?
tipo: una opcion
opciones: Buscar un pasadizo subterráneo entre las hojas | Trepar por las enredaderas luminosas | Tocar una melodía suave con tu flauta
obligatoria: si
condicion: P2 = "Seguir de largo con sigilo sin perturbar el lugar"

# ============================================================
# RAMA 2: LA ESCALINATA DE LA TORRE DEL VIENTO
# ============================================================

Q: Subes por una escalera de caracol de mármol suspendida en las nubes. En el mirador giran tres reliquias celestiales flotantes. ¿Cuál decides examinar?
tipo: una opcion
opciones: El Espejo de las Auroras | El Compás de los Destinos | El Reloj de Arena con Polvo de Estrellas
obligatoria: si
condicion: P1 = "La Escalinata de la Torre del Viento"
descripcion: Cada artefacto emite un zumbido que resuena con los vientos astrales.

Q: El espejo te muestra un reflejo de ti en el futuro, portando una corona de constelaciones. ¿Confías plenamente en la visión revelada?
tipo: si_no
obligatoria: si
condicion: P6 = "El Espejo de las Auroras"
descripcion: Las visiones del espejo pueden ser un destino certero o un espejismo de tus propios anhelos.

Q: La aguja del compás se vuelve dorada y señala tres coordenadas en el firmamento. ¿Hacia cuál de los rumbos diriges tu expedición?
tipo: una opcion
opciones: El Archipiélago de las Islas Flotantes | La Cumbre del Volcán Dormido | La Biblioteca Infinita del Tiempo
obligatoria: si
condicion: P6 = "El Compás de los Destinos"

Q: Al tocar el reloj sientes que el tiempo se ralentiza a tu alrededor. ¿Cuántos segundos de salto temporal decides invocar?
tipo: deslizable
min: 5
max: 60
paso: 5
etiqueta_izq: 5 seg
etiqueta_der: 60 seg
obligatoria: si
condicion: P6 = "El Reloj de Arena con Polvo de Estrellas"
descripcion: El tiempo se dobla a tu voluntad mientras las estrellas se detienen momentáneamente.

# ============================================================
# RAMA 3: LAS CATACUMBAS DEL FUEGO PRIMORDIAL
# ============================================================

Q: Desciendes a las profundidades de roca y basalto. Ante ti yace un Gólem de obsidiana dormido con una runa en su pecho. ¿Cómo procedes?
tipo: una opcion
opciones: Colocar tu mano sobre la runa para canalizar energía | Ofrecer un cristal de cuarzo de tu mochila | Rodear al coloso sigilosamente por la cornisa
obligatoria: si
condicion: P1 = "Las Catacumbas del Fuego Primordial"
descripcion: El calor del magma subterráneo templa el aire con chispas doradas.

Q: El coloso abre sus ojos de magma dorado y se inclina ante ti con respeto milenario. ¿Aceptas vincular tu alma como Guardián de la Forja Primordial?
tipo: si_no
obligatoria: si
condicion: P10 = "Colocar tu mano sobre la runa para canalizar energía"

Q: El cuarzo absorbe el calor volcánico y se transforma en una gema ígnea palpitante. ¿Qué poder decides infundirle?
tipo: una opcion
opciones: Escudo de Protección Incandescente | Fuego Purificador de la Verdad | Luz Perpetua para la Oscuridad
obligatoria: si
condicion: P10 = "Ofrecer un cristal de cuarzo de tu mochila"

Q: Caminas pegado al muro sobre el abismo de lava. Para mantener el equilibrio sin caer, gradúa tu firmeza y concentración mental.
tipo: deslizable
min: 10
max: 100
paso: 10
etiqueta_izq: Cauteloso (10)
etiqueta_der: Firmeza Total (100)
obligatoria: si
condicion: P10 = "Rodear al coloso sigilosamente por la cornisa"

# ============================================================
# CONVERGENCIA Y CLÍMAX: EL ALTAR CENTRAL
# ============================================================

Q: Todos los senderos conducen al Altar del Corazón Místico. Ante el fuego eterno del santuario, ¿cuál es tu elección definitiva?
tipo: una opcion
opciones: Entregar una parte de tu energía para avivar la llama eterna | Meditar en silencio absorbiendo la serenidad cósmica | Guardar el secreto y sellar el santuario para protegerlo
obligatoria: si
condicion: P1 respondida
descripcion: El viaje llega a su cénit; aquí se sella la huella de tu travesía.

Q: ¿Cómo calificas la sabiduría, misterio e impacto de tu travesía por este reino?
tipo: calificacion
estrellas: 5
obligatoria: si
condicion: P14 respondida
descripcion: Tu apreciación como explorador del santuario.

Q: Antes de cruzar el portal de regreso, ¿qué mensaje o juramento deseas grabar en la Piedra de la Eternidad para los futuros exploradores?
tipo: texto largo
obligatoria: no
condicion: P14 respondida
descripcion: Escribe tu epílogo personal, enseñanza o dedicatoria.
