/** @type {import('tailwindcss').Config} */
// Identidad visual de Sando Call (siempre modo claro; ver sando-call-marca/MARCA.txt):
//   fondo #F4F6FB · superficies #ffffff · tinta #080E1E · secundario #4C5466
//   bordes #DFE3EC · azul #0057FF (hover #0047D1) · títulos Syne 800 · texto DM Sans
//   degradé de marca (solo logo, la palabra "Call" y detalles): ver .sando-degrade en index.css
// Las escalas gray/slate y blue se redefinen acá para que todo el CRM (que usa
// clases de Tailwind fijas) tome la identidad sin tocar cada componente.
const neutros = {
  50: "#F8F9FC",
  100: "#F4F6FB", // fondo
  200: "#EAEDF4",
  300: "#DFE3EC", // bordes
  400: "#A9B0C0",
  500: "#7A8295",
  600: "#4C5466", // texto secundario
  700: "#353C4D",
  800: "#1E2434",
  900: "#080E1E", // tinta
  950: "#04070F",
};
const acento = {
  50: "#EEF4FF",
  100: "#D9E6FF",
  200: "#B3CCFF",
  300: "#80AAFF",
  400: "#4D85FF",
  500: "#1F66FF",
  600: "#0057FF", // azul principal
  700: "#0047D1", // hover
  800: "#003AA8",
  900: "#002E85",
  950: "#001A4D",
};

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class", // nunca se activa: la app es siempre clara
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Syne", "DM Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        gray: neutros,
        slate: neutros,
        blue: acento,
        acento: { DEFAULT: "#0057FF", hover: "#0047D1" },
        fondo: "#F4F6FB",
        superficie: "#ffffff",
        texto: { DEFAULT: "#080E1E", secundario: "#4C5466" },
        borde: "#DFE3EC",
        // Color primario: por defecto el azul de Sando Call (lo puede pisar
        // branding.color_primario del tenant), ver TenantProvider
        primario: "var(--color-primario)",
        // Atiendex: colores del tema (variables de .atx en index.css; claro u oscuro)
        atx: {
          bg: "var(--atx-bg)",
          panel: "var(--atx-panel)",
          panel2: "var(--atx-panel2)",
          borde: "var(--atx-borde)",
          texto: "var(--atx-texto)",
          suave: "var(--atx-suave)",
          rojo: "var(--atx-rojo)",
          "rojo-osc": "var(--atx-rojo-osc)",
          "rojo-claro": "var(--atx-rojo-claro)",
          ok: "var(--atx-ok)",
          aviso: "var(--atx-aviso)",
        },
      },
    },
  },
  plugins: [],
};
