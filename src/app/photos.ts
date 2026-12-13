/** Fotos disponibles en public/photos (las que dicen "omitir" no se usan). */
export const CENTER_PHOTO = 'photos/central2.jpeg'; // Foto central (la que se hace clic para abrir la carta)

/** Fotos del modal de pista: la cara del tubo y los dos perritos que lo acompañan. */
export const HINT_PHOTOS = {
  tube: 'photos/tubo.jpeg',
  dogLeft: 'photos/perro1.jpeg',
  dogRight: 'photos/perro2.jpeg'
};

const photo = (file: string) => `photos/${file}`;

/** 9 fotos distintas y variadas que giran alrededor de la foto central. */
export const ORBIT_PHOTOS = [
  'IMG-20260910-WA0000.jpg', // Saco mostaza
  'IMG-20260818-WA0009.jpg', // Blusa beige con sonrisa radiante
  'IMG-20260907-WA0052.jpg', // Blusa menta con audífonos
  'IMG-20260818-WA0008.jpg', // Cortinas rosas y labios brillantes
  'IMG-20260929-WA0003.jpg', // Camisa negra de flores rosas con guiño
  'IMG-20260821-WA0018.jpg', // Blusa morada
  'IMG-20261017-WA0006.jpg', // Playera blanca de Garfield
  'IMG-20260826-WA0000.jpg', // Blusa estampada blanco y negro
  'IMG-20261001-WA0006.jpg' // Saco negro con flor y carita traviesa
].map(photo);

/**
 * Cumplidos para cada una de las 9 fotos que giran en /fiesta (en el mismo orden que ORBIT_PHOTOS).
 * ✏️ EDITA ESTE TEXTO si deseas cambiar el cumplido de alguna foto.
 */
export const ORBIT_COMPLIMENTS: readonly string[] = [
  'Ese saco mostaza te queda espectacular: irradias seguridad, estilo y luz propia ✨💛',
  'Esa sonrisa radiante es capaz de alegrar el mundo entero; nunca la pierdas 😊✨',
  'Con esa mirada tranquila y dulce haces que cualquier momento se sienta especial 🌙🩵',
  'Qué foto tan bonita: transmites calidez, dulzura y una belleza natural 💖🌹',
  'Ese guiño coqueto y tu blusa de flores son pura magia y buena vibra 😉🌺',
  'El morado te sienta increíble y esa expresión tan tuya transmite pura paz 💜✨',
  'Incluso en tu versión más relajada y natural te ves adorable y única 🐾💫',
  'Elegante, auténtica y con esa sonrisa suave que siempre roba miradas 🌟🖤',
  'Esa carita traviesa con tu toque elegante siempre saca una sonrisa al instante 😜✨'
];

export interface OrbitPhotoItem {
  src: string;
  compliment: string;
  emoji: string;
}

/** 10 fotos variadas y distintas (sin repetir las de la órbita) dispersas alrededor de la carta. */
export const LETTER_PHOTOS = [
  'IMG-20260818-WA0004.jpg', // Encaje negro sacando la lengua
  'IMG-20260823-WA0001.jpg', // Camiseta azul recargada en el brazo
  'IMG-20260924-WA0033.jpg', // Blusa vino con botón dorado
  'IMG-20261007-WA0000.jpg', // Blusa negra de lunares y flores
  'IMG-20260820-WA0018.jpg', // Blusa floral sin saco
  'IMG-20260818-WA0005.jpg', // Blusa morada recargada en la mano
  'IMG-20260929-WA0002.jpg', // Camisa de flores rosas sacando la lengua
  'IMG-20260820-WA0010.jpg', // Saco negro con guiño y besito
  'IMG-20261007-WA0012.jpg', // Blusa de lunares sacando la lengua
  'IMG-20260820-WA0002.jpg' // Saco negro elegante con mirada serena
].map(photo);
