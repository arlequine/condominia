// The web of CondominIA: it runs whole in the browser and only knows what the API tells it (ADR-0031).
import { createApp } from "vue";
import "../ui/global.scss";
import App from "./app.vue";
import { router } from "./router.ts";

createApp(App).use(router).mount("#app");
