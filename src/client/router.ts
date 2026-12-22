// Which screen each address shows. Nothing is decided here about who can see it: the API does, on every request.
import { createRouter, createWebHistory } from "vue-router";
import type { RouteLocation } from "vue-router";
import { toListParams } from "../dashboards/list-params.ts";
import type { RawParams } from "../dashboards/list-params.ts";
import AppFrame from "./app-frame.vue";
import AccountsPage from "./pages/accounts-page.vue";
import ActivityPage from "./pages/activity-page.vue";
import AssistantPage from "./pages/assistant-page.vue";
import HomePage from "./pages/home-page.vue";
import LoginPage from "./pages/login-page.vue";
import NotFoundPage from "./pages/not-found-page.vue";
import SubdivisionsPage from "./pages/subdivisions-page.vue";
import UnitsPage from "./pages/units-page.vue";

declare module "vue-router" {
  interface RouteMeta {
    title?: string;
  }
}

/** What a table shows is in its address (consultas C-06 and C-07). */
const listed = (route: RouteLocation) => toListParams(route.query as RawParams);

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? false : { top: 0 }),
  routes: [
    { path: "/login", component: LoginPage },
    {
      path: "/",
      component: AppFrame,
      children: [
        { path: "", component: HomePage },
        { path: "subdivisions", component: SubdivisionsPage, props: listed, meta: { title: "Privadas" } },
        { path: "units", component: UnitsPage, props: listed, meta: { title: "Viviendas" } },
        { path: "accounts", component: AccountsPage, props: listed, meta: { title: "Cuentas" } },
        { path: "activity", component: ActivityPage, props: listed, meta: { title: "Actividad" } },
        { path: "assistant", component: AssistantPage, meta: { title: "Asistente" } },
      ],
    },
    { path: "/:rest(.*)*", component: NotFoundPage },
  ],
});
