<script setup lang="ts">
import { ref } from "vue";
import Button from "../ui/button.vue";
import Input from "../ui/input.vue";
import NativeSelect from "../ui/native-select.vue";
import type { Option } from "../ui/native-select.vue";
import { call, v1 } from "./api.ts";
import FormField from "./form-field.vue";
import FormFrame from "./form-frame.vue";
import { useForm } from "./use-form.ts";

const { sections } = defineProps<{ sections: Option[] }>();
const emit = defineEmits<{ created: [] }>();

const sectionId = ref(sections[0]?.id ?? "");
const name = ref("");
// Rejected, it keeps what was written (consultas C-13).
const { answer, sending, submit } = useForm(async () => {
  const created = await call(v1.subdivisions.$post({ json: { sectionId: sectionId.value, name: name.value } }));
  sectionId.value = sections[0]?.id ?? "";
  name.value = "";
  emit("created");
  return `Privada ${created.name} creada`;
});
</script>

<template>
  <FormFrame :answer="answer" @send="submit">
    <FormField label="Sección" field="sectionId">
      <NativeSelect id="sectionId" v-model="sectionId" :options="sections" />
    </FormField>
    <FormField label="Nombre" field="name">
      <Input id="name" v-model="name" autocomplete="off" />
    </FormField>
    <Button :disabled="sending">{{ sending ? "Guardando…" : "Crear" }}</Button>
  </FormFrame>
</template>
