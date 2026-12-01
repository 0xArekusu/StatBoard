/**
 * Comptes officiels de Coach Assistant.
 *
 * Verifies le 30/11/2026 via l'API Meta : la page Facebook renvoie bien
 * `link: https://www.facebook.com/948742711659415` et le compte Instagram
 * `username: coachassistantbasketball`.
 *
 * LinkedIn n'est pas encore liste : son URL publique de profil n'est pas
 * exposee par l'API OIDC, il faut la fournir manuellement.
 */
export const SOCIAL_LINKS = {
  facebook: "https://www.facebook.com/948742711659415",
  instagram: "https://www.instagram.com/coachassistantbasketball",
} as const;

export type SocialNetwork = keyof typeof SOCIAL_LINKS;
