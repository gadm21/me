<template>
  <div class="auth-callback">
    <div class="mark">𓂀</div>
    <h1>{{ failed ? "Sign-in didn't complete" : "You're signed in" }}</h1>
    <p>{{ failed ? 'Close this tab and try again.' : 'Return to the site — you can close this tab.' }}</p>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { completeOAuthCallback } from '@/composables/useThothBrain'

const route = useRoute()
const failed = ref(false)

onMounted(() => {
  const search = route.query ? window.location.search : ''
  const result = completeOAuthCallback(search || window.location.search)
  failed.value = !result.ok || Boolean(result.error)
  if (window.opener && !failed.value) {
    setTimeout(() => window.close(), 1200)
  }
})
</script>

<style scoped>
.auth-callback {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 2rem;
}
.mark {
  font-size: 2rem;
  margin-bottom: 1rem;
}
h1 {
  font-size: 1.15rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}
p {
  color: var(--color-text-muted, #888);
  font-size: 0.9rem;
}
</style>
