const encoder = new TextEncoder()
const decoder = new TextDecoder()

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function getAesKey(): Promise<CryptoKey> {
  const rawSecret =
    Deno.env.get('AI_ENCRYPTION_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  if (!rawSecret) {
    throw new Error('Segredo de criptografia não configurado no servidor')
  }
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(rawSecret))
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const key = await getAesKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext)
  )
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuffer))}`
}

export async function decryptSecret(payload: string): Promise<string> {
  if (!payload.startsWith('v1:')) {
    return payload
  }
  const parts = payload.split(':')
  if (parts.length !== 3) {
    throw new Error('Formato de segredo criptografado inválido')
  }
  const iv = fromBase64(parts[1])
  const cipher = fromBase64(parts[2])
  const key = await getAesKey()
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipher
  )
  return decoder.decode(plainBuffer)
}

export function maskSecret(secret: string): string {
  const trimmed = secret.trim()
  if (!trimmed) return ''
  if (trimmed.length >= 8) {
    return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
  }
  return '••••'
}
