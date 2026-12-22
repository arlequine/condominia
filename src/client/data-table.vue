<script setup lang="ts" generic="Row extends { id: string }">
// The only table of a screen: every list has the same search, pages and empty message. What it shows is in the address.
import { SearchIcon } from "@lucide/vue";
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import { listHref, toListParams } from "../dashboards/list-params.ts";
import type { PagePath } from "../dashboards/pages.ts";
import type { Paged } from "../dashboards/types.ts";
import Button from "../ui/button.vue";
import Card from "../ui/card.vue";
import Input from "../ui/input.vue";
import Table from "../ui/table.vue";
import type { Column } from "../ui/table.vue";

const { path, q } = defineProps<{
  title: string;
  path: PagePath;
  q: string;
  searchLabel: string;
  emptyMessage: string;
  columns: Column<Row>[];
  data: Paged<Row>;
}>();
/** `action`: what goes beside the title. The others, the cells of the table. */
const slots = defineSlots<Record<string, ((props: { row: Row }) => unknown) | undefined> & { action?: () => unknown }>();

const router = useRouter();
const text = ref(q);
// Going back changes what was searched.
watch(
  () => q,
  (now) => (text.value = now),
);
const search = () => router.push(listHref(path, toListParams({ q: text.value })));
const cells = Object.keys(slots).filter((name) => name !== "action");
</script>

<template>
  <div :class="$style.screen">
    <div :class="$style.top">
      <h1 :class="$style.title">{{ title }}</h1>
      <slot name="action" />
    </div>
    <form role="search" :class="$style.search" @submit.prevent="search">
      <Input v-model="text" type="search" :aria-label="searchLabel" :placeholder="searchLabel" maxlength="80" :class="$style.input" />
      <Button variant="outline" size="icon" aria-label="Buscar"><SearchIcon /></Button>
    </form>
    <Card :class="$style.card">
      <p v-if="data.rows.length === 0" :class="$style.empty">{{ q === "" ? emptyMessage : "Sin resultados" }}</p>
      <Table v-else :columns="columns" :rows="data.rows" :label="title">
        <template v-for="name in cells" :key="name" #[name]="cell"><slot :name="name" v-bind="cell" /></template>
      </Table>
    </Card>
    <nav aria-label="Páginas" :class="$style.pages">
      <span>{{ data.total }} {{ data.total === 1 ? "resultado" : "resultados" }} · Página {{ data.page }} de {{ data.pages }}</span>
      <span :class="$style.links">
        <Button v-if="data.page > 1" as-child variant="outline" size="sm">
          <RouterLink :to="listHref(path, { q, page: data.page - 1 })">Anterior</RouterLink>
        </Button>
        <Button v-if="data.page < data.pages" as-child variant="outline" size="sm">
          <RouterLink :to="listHref(path, { q, page: data.page + 1 })">Siguiente</RouterLink>
        </Button>
      </span>
    </nav>
  </div>
</template>

<style module lang="scss">
.screen {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 2rem;
}

.search {
  display: flex;
  gap: 0.5rem;
  max-width: 28rem;
}

.input {
  background: var(--search);
}

.card {
  gap: 0;
  padding-block: 0.5rem;
}

.empty {
  padding: 1.5rem;
  color: var(--muted-foreground);
  text-align: center;
}

.pages {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}

.links {
  display: flex;
  gap: 0.5rem;
}
</style>
