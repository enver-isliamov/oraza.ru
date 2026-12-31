const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INTERNAL_PATH_RE = /^\/[a-zA-Z0-9/_?=&%-]*$/
const START_CMD_RE = /^\/start(?:@\w+)?(?:\s+(\d{6}))?$/

const encoder = new TextEncoder()

function jsonResponse(payload: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function timingSafeEqualStr(a: string | null, b: string | undefined): boolean {
  if (!a || !b) return false
  const aBytes = encoder.encode(a)
  const bBytes = encoder.encode(b)
  const maxLen = Math.max(aBytes.length, bBytes.length)
  let diff = aBytes.length ^ bBytes.length
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0)
  }
  return diff === 0
}

function extractInternalSecret(req: Request): string | null {
  const headerSecret = req.headers.get('x-internal-secret')
  if (headerSecret) return headerSecret

  const authHeader = req.headers.get('authorization')
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim()
  }
  return null
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function sanitizeInternalPath(link: unknown): string {
  if (typeof link !== 'string') return '/'
  if (!link.startsWith('/') || link.startsWith('//')) return '/'
  return INTERNAL_PATH_RE.test(link) ? link : '/'
}

async function sendTelegramMessage(
  botToken: string,
  chatId: number,
  text: string,
  options?: { parseMode?: 'HTML'; disableWebPagePreview?: boolean }
): Promise<boolean> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      ...(options?.parseMode ? { parse_mode: options.parseMode } : {}),
      ...(options?.disableWebPagePreview ? { disable_web_page_preview: true } : {}),
    }),
  })
  if (!res.ok) {
    console.error('Telegram API sendMessage failed with status:', res.status)
    return false
  }
  return true
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
  const internalSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const siteUrl = (Deno.env.get('SITE_URL') || 'https://oraza.ru').replace(/\/+$/, '')

  if (!botToken || !webhookSecret || !internalSecret || !supabaseUrl || !serviceRoleKey) {
    console.error('Missing required environment configuration for telegram-bot')
    return jsonResponse({ error: 'Service misconfigured' }, 500)
  }

  const isInternal = timingSafeEqualStr(extractInternalSecret(req), internalSecret)
  const isTelegram = timingSafeEqualStr(req.headers.get('x-telegram-bot-api-secret-token'), webhookSecret)

  if (!isInternal && !isTelegram) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  let body: Record<string, any>
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400)
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  }

  try {
    // Branch A: Telegram webhook updates
    if (isTelegram && body?.message) {
      const chatType = body.message?.chat?.type
      if (chatType !== 'private') {
        return jsonResponse({ ok: true }, 200)
      }
      const chatId = body.message?.chat?.id
      const telegramUserId = body.message?.from?.id
      const text = typeof body.message?.text === 'string' ? body.message.text.trim() : ''

      if (typeof chatId !== 'number' || typeof telegramUserId !== 'number') {
        return jsonResponse({ ok: true }, 200)
      }

      const startMatch = text.match(START_CMD_RE)
      if (startMatch && startMatch[1]) {
        const authCode = startMatch[1]
        const lookupUrl = `${supabaseUrl}/rest/v1/telegram_users?auth_code=eq.${encodeURIComponent(authCode)}&select=user_id,auth_code_expires_at`
        const lookupRes = await fetch(lookupUrl, { headers: restHeaders })

        if (!lookupRes.ok) {
          console.error('telegram_users lookup failed with status:', lookupRes.status)
          await sendTelegramMessage(
            botToken,
            chatId,
            '❌ Временная ошибка при проверке кода. Попробуйте позже.'
          )
          return jsonResponse({ ok: false }, 200)
        }

        const rows = await lookupRes.json()
        const userLink = Array.isArray(rows) ? rows[0] : null
        const expiresAt = userLink?.auth_code_expires_at ? new Date(userLink.auth_code_expires_at) : null

        if (userLink?.user_id && expiresAt && expiresAt > new Date()) {
          const patchUrl = `${supabaseUrl}/rest/v1/telegram_users?user_id=eq.${encodeURIComponent(userLink.user_id)}`
          const patchRes = await fetch(patchUrl, {
            method: 'PATCH',
            headers: {
              ...restHeaders,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({
              telegram_id: telegramUserId,
              chat_id: chatId,
              auth_code: null,
              auth_code_expires_at: null,
            }),
          })

          if (patchRes.ok) {
            await sendTelegramMessage(
              botToken,
              chatId,
              '✅ Аккаунт успешно привязан! Теперь вы будете получать уведомления здесь.'
            )
          } else {
            console.error('telegram_users update failed with status:', patchRes.status)
            await sendTelegramMessage(
              botToken,
              chatId,
              '❌ Не удалось привязать аккаунт. Возможно, этот Telegram уже привязан к другому профилю.'
            )
          }
        } else {
          await sendTelegramMessage(
            botToken,
            chatId,
            '❌ Неверный или просроченный код. Сгенерируйте новый код в профиле приложения.'
          )
        }
      } else {
        const welcomeMsg =
          `👋 <b>Салям!</b> Я бот приложения <b>ORAZA</b>.\n\n` +
          `Я буду присылать вам уведомления о:\n` +
          `• 🔔 Новых откликах на ваши обращения в Ярдым\n` +
          `• 📅 Изменениях во встречах сёл, на которые вы подписаны\n` +
          `• 💬 Упоминаниях и ответах в комментариях\n\n` +
          `Чтобы начать получать уведомления, сгенерируйте 6-значный код в профиле на ${escapeHtml(siteUrl)} и отправьте:\n` +
          `<code>/start ВАШ_КОД</code>`

        await sendTelegramMessage(botToken, chatId, welcomeMsg, {
          parseMode: 'HTML',
          disableWebPagePreview: true,
        })
      }

      return jsonResponse({ ok: true }, 200)
    }

    // Branch B: Internal notification dispatch
    if (isInternal && body?.record) {
      const { user_id, title, body: msgBody, link } = body.record

      if (typeof user_id !== 'string' || !UUID_RE.test(user_id)) {
        return jsonResponse({ error: 'Invalid record' }, 400)
      }

      const lookupUrl = `${supabaseUrl}/rest/v1/telegram_users?user_id=eq.${encodeURIComponent(user_id)}&select=chat_id`
      const lookupRes = await fetch(lookupUrl, { headers: restHeaders })
      if (!lookupRes.ok) {
        console.error('telegram_users chat lookup failed with status:', lookupRes.status)
        return jsonResponse({ error: 'Lookup failed' }, 500)
      }

      const rows = await lookupRes.json()
      const chat = Array.isArray(rows) ? rows[0] : null

      if (chat?.chat_id) {
        const safeTitle = escapeHtml(String(title || 'ORAZA').slice(0, 200))
        const safeBody = escapeHtml(String(msgBody || '').slice(0, 1000))
        const safeUrl = `${siteUrl}${sanitizeInternalPath(link)}`
        const message =
          `🔔 <b>${safeTitle}</b>` +
          `${safeBody ? `\n\n${safeBody}` : ''}` +
          `\n\n🔗 <a href="${escapeHtml(safeUrl)}">Открыть в приложении</a>`

        await sendTelegramMessage(botToken, chat.chat_id, message, {
          parseMode: 'HTML',
          disableWebPagePreview: true,
        })
      }

      return jsonResponse({ success: true }, 200)
    }

    return jsonResponse({ ok: true }, 200)
  } catch (error) {
    console.error('Error in telegram-bot handler:', error instanceof Error ? error.message : 'unknown')
    return jsonResponse({ error: 'Internal server error' }, 500)
  }
})
