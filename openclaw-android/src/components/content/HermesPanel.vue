<template>
  <section class="hermes-panel">
    <div class="hermes-toolbar">
      <div>
        <h2>Hermes Agent</h2>
        <p class="hermes-subtitle">Agent Python local avec mémoire, skills et providers configurables.</p>
      </div>
      <span class="hermes-status" :class="{ ready: status.installed }">{{ status.installed ? 'Installé' : 'En attente d’installation' }}</span>
    </div>

    <div class="hermes-settings">
      <label>Provider
        <select v-model="config.provider">
          <option value="openai">OpenAI</option>
          <option value="openrouter">OpenRouter</option>
          <option value="nous">Nous Portal</option>
          <option value="anthropic">Anthropic</option>
          <option value="custom">Custom OpenAI-compatible</option>
        </select>
      </label>
      <label>Modèle
        <input v-model="config.model" placeholder="gpt-4o-mini" />
      </label>
      <label>Base URL
        <input v-model="config.baseUrl" placeholder="https://api.openai.com/v1" />
      </label>
      <label>API Key
        <input v-model="config.apiKey" type="password" autocomplete="off" placeholder="Provider API key" />
      </label>
      <button class="save-button" type="button" @click="saveConfig">Sauvegarder</button>
      <span v-if="saved" class="saved-label">Configuration sauvegardée</span>
    </div>

    <div class="hermes-messages" aria-live="polite">
      <div v-for="(item, index) in messages" :key="index" class="hermes-message" :class="item.role">{{ item.text }}</div>
    </div>
    <form class="hermes-composer" @submit.prevent="sendMessage">
      <textarea v-model="prompt" :disabled="sending" placeholder="Écrire une demande à Hermes…" @keydown.enter.exact.prevent="sendMessage" />
      <button type="submit" :disabled="sending || !prompt.trim()">{{ sending ? 'Hermes travaille…' : 'Envoyer' }}</button>
    </form>
    <p v-if="error" class="hermes-error">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

type Config = { apiKey: string; provider: string; model: string; baseUrl: string }
type Status = { installed: boolean; binary?: string }
type Message = { role: 'user' | 'assistant'; text: string }

const config = ref<Config>({ apiKey: '', provider: 'openai', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' })
const status = ref<Status>({ installed: false })
const prompt = ref('')
const sending = ref(false)
const saved = ref(false)
const error = ref('')
const messages = ref<Message[]>([{ role: 'assistant', text: 'Sélectionné : Hermes Agent. Configurez un provider puis envoyez votre première demande.' }])

async function load(): Promise<void> {
  try {
    const [statusResponse, configResponse] = await Promise.all([fetch('/hermes-api/status'), fetch('/hermes-api/config')])
    status.value = await statusResponse.json() as Status
    config.value = await configResponse.json() as Config
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

async function saveConfig(): Promise<void> {
  error.value = ''
  saved.value = false
  try {
    const response = await fetch('/hermes-api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config.value) })
    if (!response.ok) throw new Error(`Configuration HTTP ${response.status}`)
    saved.value = true
    window.setTimeout(() => { saved.value = false }, 2200)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

async function sendMessage(): Promise<void> {
  const text = prompt.value.trim()
  if (!text || sending.value) return
  prompt.value = ''
  error.value = ''
  messages.value.push({ role: 'user', text })
  sending.value = true
  try {
    const response = await fetch('/hermes-api/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text }) })
    const payload = await response.json() as { output?: string; error?: string }
    if (!response.ok) throw new Error(payload.error || `Hermes HTTP ${response.status}`)
    messages.value.push({ role: 'assistant', text: payload.output || '(Hermes n’a renvoyé aucun texte.)' })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
    messages.value.push({ role: 'assistant', text: `Erreur Hermes : ${error.value}` })
  } finally {
    sending.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.hermes-panel{display:flex;flex-direction:column;gap:14px;padding:18px;min-height:100%;background:#f8fafc}.hermes-toolbar{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.hermes-toolbar h2{margin:0;color:#0f172a;font-size:1.2rem}.hermes-subtitle{margin:4px 0 0;color:#64748b;font-size:.85rem}.hermes-status{padding:5px 9px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:.75rem}.hermes-status.ready{background:#dcfce7;color:#166534}.hermes-settings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:12px;border:1px solid #e2e8f0;border-radius:12px;background:white}.hermes-settings label{display:flex;flex-direction:column;gap:5px;color:#475569;font-size:.75rem}.hermes-settings input,.hermes-settings select{padding:8px;border:1px solid #cbd5e1;border-radius:8px;color:#0f172a;background:white}.save-button,.hermes-composer button{border:0;border-radius:8px;padding:9px 13px;background:#2563eb;color:white;font-weight:600;cursor:pointer}.saved-label{align-self:center;color:#15803d;font-size:.78rem}.hermes-messages{flex:1;min-height:240px;overflow:auto;padding:4px}.hermes-message{max-width:82%;margin:8px 0;padding:10px 12px;border-radius:11px;white-space:pre-wrap;line-height:1.45}.hermes-message.user{margin-left:auto;background:#dbeafe;color:#1e3a8a}.hermes-message.assistant{background:#e2e8f0;color:#1e293b}.hermes-composer{display:flex;gap:8px}.hermes-composer textarea{flex:1;min-height:60px;resize:vertical;border:1px solid #cbd5e1;border-radius:9px;padding:10px}.hermes-composer button:disabled{opacity:.45}.hermes-error{margin:0;color:#b91c1c;font-size:.82rem;white-space:pre-wrap}@media(max-width:650px){.hermes-settings{grid-template-columns:1fr}.hermes-composer{flex-direction:column}}
</style>
