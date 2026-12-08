/** @type {import('tailwindcss').Config} */
// Identidad visual de PymeAtenta (siempre modo claro):
//   fondo #eef0f2 · superficies #ffffff · texto #0d0e10 · secundario #555960
//   bordes #d3d6db · acento #ff4f00 (hover #c23c00) · tipografía Geist
// Las escalas gray/slate y blue se redefinen acá para que todo el CRM (que usa
// clases de Tailwind fijas) tome la identidad sin tocar cada componente.
const neutros = {
  50: "#f6f7f8",
  100: "#eef0f2", // fondo
  200: "#e4e6e9",
  300: "#d3d6db", // bordes
  400: "#a9adb4",
  500: "#7c8088",
  600: "#555960", // texto secundario
  700: "#3c3f45",
  800: "#25272b",
  900: "#0d0e10", // texto
  950: "#08090a",
};
const acento = {
  50: "#fff4ed",
  100: "#ffe5d6",
  200: "#ffc8aa",
  300: "#ffa274",
  400: "#ff763a",
  500: "#ff5f17",
  600: "#ff4f00", // acento
  700: "#c23c00", // hover
  800: "#9a3000",
  900: "#7a2700",
  950: "#421400",
};

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class", // nunca se activa: la app es siempre clara
  theme: {
    extend: {
      fontFamily: {
        sans: ["Geist", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["Geist Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        gray: neutros,
        slate: neutros,
        blue: acento,
        acento: { DEFAULT: "#ff4f00", hover: "#c23c00" },
        fondo: "#eef0f2",
        superficie: "#ffffff",
        texto: { DEFAULT: "#0d0e10", secundario: "#555960" },
        borde: "#d3d6db",
        // Color primario: por defecto el acento de PymeAtenta (lo puede pisar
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
