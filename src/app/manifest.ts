import type { MetadataRoute } from "next";

// Permite instalar o app no celular e no computador (PWA). Não há service worker:
// o app continua precisando de internet.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Zeraí",
    short_name: "Zeraí",
    description: "Organize os jogos que você e seus amigos querem zerar.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    // slate-950 do tema escuro, o padrão do app.
    background_color: "#020617",
    theme_color: "#020617",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
