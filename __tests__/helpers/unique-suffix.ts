let counter = 0;

/**
 * Suffixe des comptes de test, unique même pour deux comptes créés dans la
 * même milliseconde : heure (base 36, 8 caractères) + compteur du processus
 * + 2 caractères au hasard (autre processus de test). `test-` + suffixe tient
 * dans les 20 caractères d'un nom d'utilisateur.
 */
export function uniqueTestSuffix(): string {
  counter += 1;
  const random = Math.floor(Math.random() * 36 * 36).toString(36).padStart(2, "0");
  return `${Date.now().toString(36)}${counter.toString(36)}${random}`;
}
