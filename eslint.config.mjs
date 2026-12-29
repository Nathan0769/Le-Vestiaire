import nextConfig from "eslint-config-next/core-web-vitals";
import reactYouMightNotNeedAnEffect from "eslint-plugin-react-you-might-not-need-an-effect";

const eslintConfig = [
  {
    ignores: [
      "scripts/**",       // Scripts utilitaires (non-production)
      "components/ui/**", // Composants Shadcn (code tiers)
    ],
  },
  ...nextConfig,
  {
    plugins: {
      "react-you-might-not-need-an-effect": reactYouMightNotNeedAnEffect,
    },
    rules: {
      ...reactYouMightNotNeedAnEffect.configs.recommended.rules,
      // Faux positif dans Next.js : les Server Components utilisent try/catch + JSX légitimement
      "react-hooks/error-boundaries": "off",
      // Pattern intentionnel pour lecture SSR-safe depuis localStorage/cookies au montage
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // Liens et navigations internes : toujours par @/i18n/routing, qui garde la
    // langue affichée (/en/...) sans dépendre d'un cookie. next/link et le
    // router de next/navigation mèneraient vers la page française.
    // notFound, useSearchParams et useParams restent permis.
    files: ["app/\\[locale\\]/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/link",
              message: "Utiliser Link de @/i18n/routing (chemin sans langue).",
            },
            {
              name: "next/navigation",
              importNames: ["redirect", "permanentRedirect", "useRouter", "usePathname"],
              message: "Utiliser redirect, permanentRedirect, useRouter, usePathname de @/i18n/routing (chemin sans langue).",
            },
          ],
        },
      ],
    },
  },
  {
    // Exception : fichier en cours dans un autre chantier, sa redirection passe
    // déjà par localizedPath. À migrer après le chantier getAdjacentJerseys.
    files: ["app/\\[locale\\]/jerseys/\\[leagueId\\]/clubs/\\[clubId\\]/jerseys/\\[id\\]/page.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
];

export default eslintConfig;
