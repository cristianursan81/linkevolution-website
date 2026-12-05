import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Send, X } from 'lucide-react'
import logo from '@/assets/logo.png'
import { SITE } from '@/lib/site.js'

const STORAGE_VISITOR = 'le_visitor'
const STORAGE_CONV = 'le_conversation'

function offlineReply(question) {
  const text = question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  if (/\b(?:what|how|can|hello|would|could|does|do you|is there)\b/.test(text)) {
    if (/\b(?:whatsapp|instagram|crm|voice)\b/.test(text)) {
      return 'The demo currently covers website chat only. I can’t confirm other integrations here.'
    }
    if (/\b(?:demo|hello|what (?:can you do|do you do))\b/.test(text)) {
      return 'The demo shows how website chat answers common questions and collects requests for your team.'
    }
    return 'I couldn’t send your message. You can try again in a moment.'
  }
  if (/\b(?:whatsapp|instagram|crm|voz)\b/.test(text)) {
    return 'En la demo solo está confirmado el chat web. No puedo confirmar otras integraciones desde aquí.'
  }
  if (/\b(?:demo|hola|que sabes hacer|que puedes hacer|que hace linkevolution)\b/.test(text)) {
    return 'La demo te enseña cómo el chat web responde preguntas frecuentes y recoge solicitudes para tu equipo.'
  }
  return 'No he podido enviar tu mensaje. Puedes volver a intentarlo en un momento.'
}

function visitorId() {
  let id = localStorage.getItem(STORAGE_VISITOR)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(STORAGE_VISITOR, id)
  }
  return id
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hola, soy el asistente virtual de ${SITE.name}. Puedo explicarte qué hace el chat web, enseñarte un ejemplo para tu negocio o ayudarte a dejar una consulta para el equipo de atención al cliente.`,
    },
  ])
  const widget = useRef(null)
  const transcript = useRef(null)

  useEffect(() => {
    const list = transcript.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, open, busy])

  useEffect(() => {
    const viewport = window.visualViewport
    const widgetNode = widget.current
    if (!open || !viewport || !widgetNode) return

    // iOS can resize the visible viewport without resizing the layout viewport.
    // Leave pinch zoom alone; compensate only at the normal scale.
    function syncViewport() {
      const normalScale = Math.abs(viewport.scale - 1) < 0.01
      const bottomInset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      widgetNode.style.setProperty('--chat-keyboard-inset', normalScale ? `${bottomInset}px` : '0px')
      if (normalScale) widgetNode.style.setProperty('--chat-viewport-height', `${viewport.height}px`)
      else widgetNode.style.removeProperty('--chat-viewport-height')
    }

    syncViewport()
    viewport.addEventListener('resize', syncViewport)
    viewport.addEventListener('scroll', syncViewport)
    return () => {
      viewport.removeEventListener('resize', syncViewport)
      viewport.removeEventListener('scroll', syncViewport)
      widgetNode.style.removeProperty('--chat-keyboard-inset')
      widgetNode.style.removeProperty('--chat-viewport-height')
    }
  }, [open])

  async function send(e) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', text }])
    setBusy(true)
    try {
      const res = await fetch(SITE.agentUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitor_id: visitorId(),
          conversation_id: localStorage.getItem(STORAGE_CONV) || undefined,
          body: text,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || typeof data.reply !== 'string') throw new Error('Chat unavailable')
      const silentHandoff = data.escalated === true && !data.reply.trim() && typeof data.conversation_id === 'string'
      if (!data.reply.trim() && !silentHandoff) throw new Error('Chat unavailable')
      if (data.conversation_id) {
        localStorage.setItem(STORAGE_CONV, data.conversation_id)
      }
      // A paused conversation may accept details without another assistant reply.
      if (silentHandoff) return
      // Older API replicas may still surface these provider errors during rollout.
      const technicalReply = /no tiene clave de IA configurada|no puedo completar la respuesta automática/i.test(data.reply)
      setMessages((m) => [...m, { role: 'assistant', text: technicalReply ? offlineReply(text) : data.reply }])
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          text: offlineReply(text),
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={widget} className="chat-widget z-50 flex flex-col items-end gap-3 pointer-events-none">
      {open && (
        <div id="linkevolution-chat" className="chat-panel pointer-events-auto flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex shrink-0 items-center gap-2 bg-slate-900 py-2 pl-4 pr-2 text-white">
            <img src={logo} alt="" className="h-8 w-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{SITE.name}</p>
              <p className="text-xs text-slate-300">Asistente virtual</p>
            </div>
            <button type="button" className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Cerrar chat">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div ref={transcript} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-slate-50 p-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <p
                  className={`min-w-0 max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] ${
                    m.role === 'user' ? 'bg-teal-600 text-white' : 'bg-white text-slate-800 shadow-sm'
                  }`}
                >
                  {m.text}
                </p>
              </div>
            ))}
            {busy && <p className="text-xs text-slate-400">Escribiendo…</p>}
          </div>
          <form onSubmit={send} className="flex min-w-0 shrink-0 gap-2 border-t border-slate-200 p-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu pregunta…"
              aria-label="Escribe tu pregunta"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-base outline-none focus:border-teal-500 sm:text-sm"
              maxLength={2000}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white disabled:opacity-40"
              aria-label="Enviar"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white shadow-lg hover:bg-teal-700"
        aria-label={open ? 'Cerrar chat' : 'Abrir chat'}
        aria-expanded={open}
        aria-controls={open ? 'linkevolution-chat' : undefined}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  )
}
