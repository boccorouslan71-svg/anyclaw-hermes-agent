import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'

const prefixBin = process.env.PREFIX ? join(process.env.PREFIX, 'bin') : ''
const hermesBin = prefixBin ? join(prefixBin, 'hermes') : 'hermes'
const homeDir = process.env.HOME || process.cwd()
const configDir = join(homeDir, '.hermes')
const configFile = join(configDir, 'anyclaw-config.json')

type HermesConfig = {
  apiKey: string
  provider: string
  model: string
  baseUrl: string
}

function setJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Uint8Array[] = []
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  if (chunks.length === 0) return {}
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {}
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

async function loadConfig(): Promise<HermesConfig> {
  try {
    const parsed = JSON.parse(await readFile(configFile, 'utf8')) as Record<string, unknown>
    return {
      apiKey: asString(parsed.apiKey),
      provider: asString(parsed.provider, 'openai'),
      model: asString(parsed.model, 'gpt-4o-mini'),
      baseUrl: asString(parsed.baseUrl, 'https://api.openai.com/v1'),
    }
  } catch {
    return { apiKey: '', provider: 'openai', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' }
  }
}

async function saveConfig(input: Record<string, unknown>): Promise<HermesConfig> {
  const config: HermesConfig = {
    apiKey: asString(input.apiKey),
    provider: asString(input.provider, 'openai'),
    model: asString(input.model, 'gpt-4o-mini'),
    baseUrl: asString(input.baseUrl, 'https://api.openai.com/v1'),
  }
  await mkdir(configDir, { recursive: true })
  await writeFile(configFile, JSON.stringify(config, null, 2), { mode: 0o600 })
  return config
}

async function commandExists(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(hermesBin, ['--help'], { stdio: ['ignore', 'ignore', 'ignore'] })
    proc.once('error', () => resolve(false))
    proc.once('exit', (code) => resolve(code === 0 || code === 1))
  })
}

async function runHermes(prompt: string, config: HermesConfig): Promise<{ ok: boolean; output: string; error?: string }> {
  if (!(await commandExists())) {
    return { ok: false, output: '', error: 'Hermes is not installed. Complete the first-run installation and retry.' }
  }
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      HERMES_API_KEY: config.apiKey,
      OPENAI_API_KEY: config.apiKey,
      OPENROUTER_API_KEY: config.provider === 'openrouter' ? config.apiKey : process.env.OPENROUTER_API_KEY,
      HERMES_PROVIDER: config.provider,
      HERMES_MODEL: config.model,
      OPENAI_BASE_URL: config.baseUrl,
    }
    const proc = spawn(hermesBin, [], { cwd: homeDir, env, stdio: ['pipe', 'pipe', 'pipe'] })
    let output = ''
    let errors = ''
    const timer = setTimeout(() => {
      proc.kill('SIGTERM')
      resolve({ ok: false, output: output.trim(), error: `Hermes timed out after 120 seconds: ${errors.trim()}` })
    }, 120_000)
    proc.stdout.setEncoding('utf8')
    proc.stderr.setEncoding('utf8')
    proc.stdout.on('data', (chunk: string) => { output += chunk })
    proc.stderr.on('data', (chunk: string) => { errors += chunk })
    proc.once('error', (error) => {
      clearTimeout(timer)
      resolve({ ok: false, output: output.trim(), error: `${error.message}\n${errors.trim()}`.trim() })
    })
    proc.once('close', (code) => {
      clearTimeout(timer)
      resolve({ ok: code === 0, output: output.trim(), error: code === 0 ? undefined : `${errors.trim()} (exit ${code})`.trim() })
    })
    proc.stdin.write(`${prompt.trim()}\n`)
    proc.stdin.end()
  })
}

export function createHermesBridgeMiddleware() {
  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    try {
      if (!req.url) return next()
      const path = new URL(req.url, 'http://localhost').pathname
      if (req.method === 'GET' && path === '/hermes-api/status') {
        const installed = await commandExists()
        setJson(res, 200, { installed, binary: hermesBin, configFile })
        return
      }
      if (req.method === 'GET' && path === '/hermes-api/config') {
        setJson(res, 200, await loadConfig())
        return
      }
      if (req.method === 'POST' && path === '/hermes-api/config') {
        setJson(res, 200, { ok: true, config: await saveConfig(await readJsonBody(req)) })
        return
      }
      if (req.method === 'POST' && path === '/hermes-api/message') {
        const body = await readJsonBody(req)
        const prompt = asString(body.message)
        if (!prompt) { setJson(res, 400, { error: 'message is required' }); return }
        const result = await runHermes(prompt, await loadConfig())
        setJson(res, result.ok ? 200 : 502, result)
        return
      }
      next()
    } catch (error) {
      setJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
  }
  return middleware
}
