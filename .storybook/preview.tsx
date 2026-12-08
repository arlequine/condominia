import type { Preview } from "@storybook/nextjs-vite";
import "../src/app/globals.css";

const preview: Preview = {
  tags: ["autodocs"],
  parameters: { nextjs: { appDirectory: true } },
  initialGlobals: { theme: "light" },
  globalTypes: {
    theme: {
      description: "Tema",
      toolbar: {
        icon: "mirror",
        items: [
          { value: "light", title: "Claro" },
          { value: "dark", title: "Oscuro" },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, { globals }) => {
      // On <html>, like the app: a panel is painted outside the story, and would miss a class on a wrapper.
      document.documentElement.className = globals.theme === "dark" ? "dark" : "light";
      return <Story />;
    },
  ],
};

export default preview;
