<script lang="ts">
export interface Column<Row> {
  key: string;
  header: string;
  /** What the cell says. For anything else, a slot with the name of the key. */
  text?: (row: Row) => string | number;
}
</script>

<script setup lang="ts" generic="Row extends { id: string }">
defineProps<{ label: string; columns: Column<Row>[]; rows: Row[] }>();
defineSlots<Record<string, ((props: { row: Row }) => unknown) | undefined>>();
</script>

<template>
  <div :class="$style.container">
    <table :class="$style.table" :aria-label="label">
      <thead>
        <tr>
          <th v-for="{ key, header } in columns" :key="key">{{ header }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td v-for="{ key, text } in columns" :key="key">
            <slot :name="key" :row="row">{{ text?.(row) }}</slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .container {
    position: relative;
    width: 100%;
    overflow-x: auto;
  }

  .table {
    @include text-sm;

    width: 100%;

    tr {
      border-bottom: 1px solid var(--border);
      transition: background-color 150ms;

      @include hover {
        background: var(--accent);
        color: var(--accent-foreground);
      }
    }

    tbody tr:last-child {
      border-bottom: 0;
    }

    th {
      height: 2.5rem;
      padding-inline: 1rem;
      color: var(--muted-foreground);
      font-weight: 500;
      text-align: left;
      vertical-align: middle;
      white-space: nowrap;
    }

    td {
      padding: 0.5rem 1rem;
      vertical-align: middle;
      white-space: nowrap;
    }
  }
}
</style>
