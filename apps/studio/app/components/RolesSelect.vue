<script setup lang="ts">
const modelValue = defineModel<string[]>({ default: () => [] })

const availableRoles = ref<Record<string, string | null>>({})
const selectedRole = ref<string>()
const loading = ref(false)

const roleOptions = computed(() => {
  return Object.keys(availableRoles.value)
    .filter(r => !modelValue.value.includes(r))
    .map(r => ({ label: r, value: r }))
})

async function fetchRoles() {
  loading.value = true
  try {
    const res = await $fetch<Record<string, string | null>>('/server-api/api/config/roles')
    availableRoles.value = res ?? {}
  } catch {
    availableRoles.value = {}
  } finally {
    loading.value = false
  }
}

function addRole(val: string) {
  if (val && !modelValue.value.includes(val)) {
    modelValue.value = [...modelValue.value, val]
  }
  selectedRole.value = undefined
}

function removeRole(index: number) {
  modelValue.value = modelValue.value.filter((_, i) => i !== index)
}

onMounted(fetchRoles)
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5 rounded-lg border border-muted bg-background px-2 py-1.5">
    <UBadge
      v-for="(role, idx) in modelValue"
      :key="idx"
      color="neutral"
      variant="subtle"
      size="sm"
    >
      {{ role }}
      <button class="ml-1 text-muted hover:text-error" @click="removeRole(idx)">
        <UIcon name="i-lucide-trash-2" class="size-3" />
      </button>
    </UBadge>
    <USelect
      v-if="roleOptions.length > 0"
      v-model="selectedRole"
      :items="roleOptions"
      :loading="loading"
      placeholder="Add role..."
      size="sm"
      variant="none"
      class="flex-1 min-w-24"
      @update:model-value="addRole"
    />
    <span v-else-if="Object.keys(availableRoles).length === 0 && !loading" class="text-xs text-muted italic">No roles defined</span>
    <span v-else-if="roleOptions.length === 0 && modelValue.length > 0" class="text-xs text-muted italic">All roles added</span>
  </div>
</template>
