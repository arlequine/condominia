import { setup } from "@storybook/vue3-vite";
import type { Preview } from "@storybook/vue3-vite";
import { createMemoryHistory, createRouter } from "vue-router";
import "../src/ui/global.scss";

// The links of a story have somewhere to point to.
setup((app) => {
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: "/:rest(.*)*", component: { render: () => null } }] }));
});

const preview: Preview = {
  tags: ["autodocs"],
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
    (_, { globals }) => {
      // On <html>, like the app: a panel is painted outside the story, and would miss a class on a wrapper.
      document.documentElement.className = globals["theme"] === "dark" ? "dark" : "light";
      return { template: "<story />" };
    },
  ],
};

export default preview;
