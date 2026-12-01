/**
 * Comptes officiels de Coach Assistant.
 *
 * Verifies le 30/11/2026 : la page Facebook renvoie
 * `link: https://www.facebook.com/948742711659415` via l'API Meta, le compte
 * Instagram renvoie `username: coachassistantbasketball`, et le compte TikTok a
 * ete fourni par le proprietaire.
 *
 * Tableau plutot qu'objet : l'ordre d'affichage dans le panneau est explicite.
 */
export const SOCIAL_LINKS = [
  {
    key: "facebook",
    url: "https://www.facebook.com/948742711659415",
    icon: "facebook",
  },
  {
    key: "instagram",
    url: "https://www.instagram.com/coachassistantbasketball",
    icon: "instagram",
  },
  {
    key: "tiktok",
    url: "https://www.tiktok.com/@coachassistantbasketball",
    // MaterialCommunityIcons n'a pas d'icone TikTok (marque deposee).
    icon: "music-note",
  },
] as const;

export type SocialLink = (typeof SOCIAL_LINKS)[number];
