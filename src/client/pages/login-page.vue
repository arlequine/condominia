<script setup lang="ts">
import { Building2Icon } from "@lucide/vue";
import { ref } from "vue";
import { useRouter } from "vue-router";
import Button from "../../ui/button.vue";
import CardContent from "../../ui/card-content.vue";
import CardHeader from "../../ui/card-header.vue";
import Card from "../../ui/card.vue";
import Input from "../../ui/input.vue";
import { call, v1 } from "../api.ts";
import FormField from "../form-field.vue";
import FormFrame from "../form-frame.vue";
import ThemeToggle from "../theme-toggle.vue";
import { useForm } from "../use-form.ts";

const router = useRouter();
const email = ref("");
const password = ref("");
const { answer, sending, submit } = useForm(async () => {
  const credentials = { email: email.value, password: password.value };
  // Whatever happens, it is not kept (consultas C-13).
  password.value = "";
  await call(v1.session.$post({ json: credentials }));
  await router.push("/");
  return "";
});
</script>

<template>
  <div :class="$style.screen">
    <header :class="$style.header"><ThemeToggle /></header>
    <main :class="$style.main">
      <p :class="$style.brand"><Building2Icon aria-hidden="true" />CondominIA</p>
      <Card>
        <CardHeader><h1 :class="$style.title">Iniciar sesión</h1></CardHeader>
        <CardContent>
          <FormFrame :answer="answer" @send="submit">
            <FormField label="Correo" field="email">
              <Input id="email" v-model="email" name="email" type="email" autocomplete="username" />
            </FormField>
            <FormField label="Contraseña" field="password">
              <Input id="password" v-model="password" name="password" type="password" autocomplete="current-password" />
            </FormField>
            <Button :disabled="sending">{{ sending ? "Entrando…" : "Entrar" }}</Button>
          </FormFrame>
        </CardContent>
      </Card>
    </main>
  </div>
</template>

<style module lang="scss">
.screen {
  display: flex;
  flex-direction: column;
  min-height: 100svh;
}

.header {
  display: flex;
  justify-content: flex-end;
  padding: 0.5rem;
}

.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 1.5rem;
  width: 100%;
  max-width: 24rem;
  margin-inline: auto;
  padding: 1rem 1rem 4rem;
}

.brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 2rem;

  svg {
    width: 1.75rem;
    height: 1.75rem;
    color: var(--primary);
  }
}

.title {
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.75rem;
}
</style>
