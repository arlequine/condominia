<script setup lang="ts">
// The frame of every screen behind a session. Hiding a link protects nothing: the API checks each request.
import { Building2Icon, LogOutIcon, MenuIcon } from "@lucide/vue";
import { onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import Alert from "../ui/alert.vue";
import Button from "../ui/button.vue";
import Sheet from "../ui/sheet.vue";
import { call, v1 } from "./api.ts";
import Failed from "./failed.vue";
import Loading from "./loading.vue";
import NavLinks from "./nav-links.vue";
import { session } from "./session.ts";
import ThemeToggle from "./theme-toggle.vue";
import { useLoad } from "./use-load.ts";

const ROLE_NAMES = { admin: "Administración", guard: "Guardia", resident: "Residente" };

const router = useRouter();
const menuOpen = ref(false);

const { failure, reload } = useLoad(async () => {
  session.value = { kind: "open", ...(await call(v1.me.$get())) };
});
const leaving = ref<string | null>(null);

// Without a session, to log in (acceso L-05).
watch(session, ({ kind }) => {
  if (kind === "ended") void router.replace("/login");
});
// The next person to log in must not see the frame of this one.
onUnmounted(() => (session.value = { kind: "unknown" }));

async function logOut() {
  leaving.value = null;
  try {
    await call(v1.session.$delete());
    await router.push("/login");
  } catch (error) {
    leaving.value = (error as Error).message;
  }
}

/** The frame stays when the screen changes, so choosing a link has to close the menu. */
function closeOnLink(event: MouseEvent) {
  if ((event.target as Element).closest("a")) menuOpen.value = false;
}
</script>

<template>
  <main v-if="session.kind === 'blocked'" :class="$style.blocked">
    <Alert>{{ session.message }}</Alert>
    <Button variant="ghost" @click="logOut"><LogOutIcon />Cerrar sesión</Button>
  </main>

  <div v-else-if="session.kind === 'open'" :class="$style.frame">
    <aside :class="$style.sidebar">
      <p :class="$style.brand"><Building2Icon aria-hidden="true" />CondominIA</p>
      <NavLinks :role="session.role" />
    </aside>
    <div>
      <header :class="$style.header">
        <Sheet v-model:open="menuOpen" title="Menú" hide-title side="left" :class="$style.menu" @click="closeOnLink">
          <template #trigger>
            <Button variant="ghost" size="icon" aria-label="Abrir menú" :class="$style.openMenu"><MenuIcon /></Button>
          </template>
          <p :class="$style.brand"><Building2Icon aria-hidden="true" />CondominIA</p>
          <NavLinks :role="session.role" />
        </Sheet>
        <span :class="$style.who">{{ [...session.residentials, ROLE_NAMES[session.role]].join(" · ") }}</span>
        <div :class="$style.actions">
          <ThemeToggle />
          <Button variant="ghost" @click="logOut"><LogOutIcon /><span :class="$style.logOut">Cerrar sesión</span></Button>
        </div>
      </header>
      <main :class="$style.main">
        <Failed v-if="leaving" :message="leaving" @retry="logOut" />
        <RouterView v-else />
      </main>
    </div>
  </div>

  <Failed v-else-if="failure && session.kind === 'unknown'" :message="failure.message" @retry="reload" />
  <main v-else :class="$style.main"><Loading /></main>
</template>

<style module lang="scss">
.blocked {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1rem;
  max-width: 24rem;
  min-height: 100svh;
  margin-inline: auto;
  padding: 1rem;
}

.frame {
  min-height: 100svh;

  @media (width >= 48rem) {
    display: grid;
    grid-template-columns: 15rem minmax(0, 1fr);
  }
}

.sidebar {
  display: none;
  padding: 1rem;
  background: var(--sidebar);
  color: var(--sidebar-foreground);

  @media (width >= 48rem) {
    position: sticky;
    top: 0;
    display: block;
    height: 100svh;
    overflow-y: auto;
  }
}

.menu {
  gap: 0;
  padding: 1rem;
  background: var(--sidebar);
  color: var(--sidebar-foreground);
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-inline: 0.75rem;
  color: var(--sidebar-foreground);
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.75rem;

  svg {
    width: 1.25rem;
    height: 1.25rem;
    color: var(--sidebar-primary);
  }
}

.header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}

.openMenu {
  @media (width >= 48rem) {
    display: none;
  }
}

.who {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-left: auto;
}

.logOut {
  @media (width < 40rem) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

.main {
  padding: 1rem;

  @media (width >= 48rem) {
    padding: 1.5rem;
  }
}
</style>
