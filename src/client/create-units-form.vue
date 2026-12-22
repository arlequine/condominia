<script setup lang="ts">
import { ref } from "vue";
import Button from "../ui/button.vue";
import NativeSelect from "../ui/native-select.vue";
import type { Option } from "../ui/native-select.vue";
import Textarea from "../ui/textarea.vue";
import { call, v1 } from "./api.ts";
import FormField from "./form-field.vue";
import FormFrame from "./form-frame.vue";
import { useForm } from "./use-form.ts";

const { subdivisions } = defineProps<{ subdivisions: Option[] }>();
const emit = defineEmits<{ created: [] }>();

const subdivisionId = ref(subdivisions[0]?.id ?? "");
const text = ref("");
const { answer, sending, submit } = useForm(async () => {
  // One unit per line; empty lines do not count (consultas C-13).
  const labels = text.value.split(/\r?\n/).filter((line) => line.trim() !== "");
  const { created } = await call(v1.units.$post({ json: { subdivisionId: subdivisionId.value, labels } }));
  subdivisionId.value = subdivisions[0]?.id ?? "";
  text.value = "";
  emit("created");
  return created === 1 ? "1 vivienda agregada" : `${created} viviendas agregadas`;
});
</script>

<template>
  <FormFrame :answer="answer" @send="submit">
    <FormField label="Privada" field="subdivisionId">
      <NativeSelect id="subdivisionId" v-model="subdivisionId" :options="subdivisions" />
    </FormField>
    <FormField label="Viviendas" field="labels">
      <Textarea id="labels" v-model="text" aria-describedby="labels-help" :class="$style.labels" />
      <p id="labels-help" :class="$style.help">Una por línea. Si alguna tiene un error, no se guarda ninguna.</p>
    </FormField>
    <Button :disabled="sending">{{ sending ? "Guardando…" : "Agregar" }}</Button>
  </FormFrame>
</template>

<style module lang="scss">
.labels {
  min-height: 8rem;
  max-height: 15rem;
}

.help {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}
</style>
