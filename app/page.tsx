'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { FiSend, FiPlus, FiMenu, FiMessageSquare, FiChevronDown, FiX } from 'react-icons/fi'

// ── Constants ──────────────────────────────────────────────────────
const AGENT_ID = '6995ac891055ffd099be87e5'
const AGENT_NAME = 'Chat Agent'

const SUGGESTED_PROMPTS = [
  { title: 'Explain quantum computing', desc: 'in simple terms anyone can understand' },
  { title: 'Help me write an email', desc: 'for a professional follow-up after a meeting' },
  { title: 'Brainstorm startup ideas', desc: 'using AI to solve everyday problems' },
  { title: 'What is the meaning of life?', desc: 'a philosophical exploration of purpose' },
]

const SAMPLE_MESSAGES: ChatMessage[] = [
  { id: 's1', role: 'user', content: 'Can you explain how machine learning works?', timestamp: Date.now() - 120000 },
  { id: 's2', role: 'assistant', content: '**Machine learning** is a subset of artificial intelligence that enables systems to learn and improve from experience without being explicitly programmed.\n\nHere are the key concepts:\n\n### 1. Training Data\nML models learn from large datasets. The quality and quantity of data directly affects performance.\n\n### 2. Algorithms\nCommon algorithms include:\n- **Supervised Learning** - learns from labeled examples\n- **Unsupervised Learning** - finds patterns in unlabeled data\n- **Reinforcement Learning** - learns through trial and error\n\n### 3. Model Training\nThe algorithm iterates over the data, adjusting internal parameters to minimize prediction errors.\n\n### 4. Prediction\nOnce trained, the model can make predictions on new, unseen data.\n\nWould you like me to dive deeper into any of these areas?', timestamp: Date.now() - 90000 },
  { id: 's3', role: 'user', content: 'What about deep learning specifically?', timestamp: Date.now() - 60000 },
  { id: 's4', role: 'assistant', content: '**Deep learning** is a specialized branch of machine learning that uses artificial neural networks with multiple layers (hence "deep").\n\n### How It Differs from Traditional ML\n\n- **Feature extraction**: Traditional ML requires manual feature engineering. Deep learning automatically discovers relevant features.\n- **Data requirements**: Deep learning typically needs much more data to perform well.\n- **Computational power**: Requires GPUs or TPUs for efficient training.\n\n### Common Architectures\n\n1. **CNNs** (Convolutional Neural Networks) - excellent for image recognition\n2. **RNNs** (Recurrent Neural Networks) - designed for sequential data like text\n3. **Transformers** - the architecture behind modern language models like GPT\n\n### Real-World Applications\n\n- Self-driving cars\n- Voice assistants (Siri, Alexa)\n- Medical image diagnosis\n- Language translation\n\nDeep learning has revolutionized AI capabilities in the last decade, especially in computer vision and natural language processing.', timestamp: Date.now() - 30000 },
]

// ── Types ──────────────────────────────────────────────────────────
interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  error?: boolean
}

interface ChatSession {
  id: string
  sessionId: string
  title: string
  messages: ChatMessage[]
  createdAt: number
}

// ── Markdown Renderer ──────────────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) {
    const codeParts = text.split(/`(.*?)`/g)
    if (codeParts.length === 1) return text
    return codeParts.map((part, i) =>
      i % 2 === 1 ? (
        <code key={i} className="px-1.5 py-0.5 rounded bg-muted text-foreground text-xs font-mono">{part}</code>
      ) : (
        <span key={i}>{part}</span>
      )
    )
  }
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <span key={i}>{formatInlineCode(part)}</span>
    )
  )
}

function formatInlineCode(text: string) {
  const codeParts = text.split(/`(.*?)`/g)
  if (codeParts.length === 1) return text
  return codeParts.map((part, i) =>
    i % 2 === 1 ? (
      <code key={i} className="px-1.5 py-0.5 rounded bg-muted text-foreground text-xs font-mono">{part}</code>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let inCodeBlock = false
  let codeBlockContent: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (line.startsWith('```')) {
      if (inCodeBlock) {
        elements.push(
          <pre key={`code-${i}`} className="my-2 p-3 rounded-lg bg-muted overflow-x-auto">
            <code className="text-xs font-mono text-foreground">{codeBlockContent.join('\n')}</code>
          </pre>
        )
        codeBlockContent = []
        inCodeBlock = false
      } else {
        inCodeBlock = true
      }
      continue
    }

    if (inCodeBlock) {
      codeBlockContent.push(line)
      continue
    }

    if (line.startsWith('### ')) {
      elements.push(<h4 key={i} className="font-semibold text-sm mt-3 mb-1">{formatInline(line.slice(4))}</h4>)
    } else if (line.startsWith('## ')) {
      elements.push(<h3 key={i} className="font-semibold text-base mt-3 mb-1">{formatInline(line.slice(3))}</h3>)
    } else if (line.startsWith('# ')) {
      elements.push(<h2 key={i} className="font-bold text-lg mt-4 mb-2">{formatInline(line.slice(2))}</h2>)
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(<li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>)
    } else if (/^\d+\.\s/.test(line)) {
      elements.push(<li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>)
    } else if (!line.trim()) {
      elements.push(<div key={i} className="h-1.5" />)
    } else {
      elements.push(<p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>)
    }
  }

  if (inCodeBlock && codeBlockContent.length > 0) {
    elements.push(
      <pre key="code-end" className="my-2 p-3 rounded-lg bg-muted overflow-x-auto">
        <code className="text-xs font-mono text-foreground">{codeBlockContent.join('\n')}</code>
      </pre>
    )
  }

  return <div className="space-y-1">{elements}</div>
}

// ── Typing Indicator ───────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 px-4 py-2 max-w-2xl">
      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
        <FiMessageSquare className="w-3.5 h-3.5 text-muted-foreground" />
      </div>
      <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white/75 backdrop-blur-md border border-white/20 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

// ── Time Formatting ────────────────────────────────────────────────
function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// ── Message Bubble ─────────────────────────────────────────────────
function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'

  return (
    <div className={cn('flex items-start gap-3 px-4 py-2 max-w-2xl', isUser ? 'ml-auto flex-row-reverse' : '')}>
      {!isUser && (
        <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
          <FiMessageSquare className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
      )}
      <div className={cn('flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'px-4 py-2.5 rounded-2xl max-w-lg',
            isUser
              ? 'bg-primary text-primary-foreground rounded-tr-sm'
              : 'bg-white/75 backdrop-blur-md border border-white/20 shadow-sm text-foreground rounded-tl-sm',
            message.error ? 'border-destructive/30 bg-destructive/5' : ''
          )}
        >
          {isUser ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
          ) : message.error ? (
            <p className="text-sm text-destructive">{message.content}</p>
          ) : (
            renderMarkdown(message.content)
          )}
        </div>
        <span className="text-[10px] text-muted-foreground/60 px-1">{formatTime(message.timestamp)}</span>
      </div>
    </div>
  )
}

// ── Scroll-to-Bottom Button ────────────────────────────────────────
function ScrollToBottomButton({ onClick, visible }: { onClick: () => void; visible: boolean }) {
  if (!visible) return null
  return (
    <button
      onClick={onClick}
      className="absolute bottom-28 left-1/2 -translate-x-1/2 z-10 w-9 h-9 rounded-full bg-white/80 backdrop-blur-md border border-border shadow-md flex items-center justify-center transition-all duration-200 hover:shadow-lg hover:bg-white"
    >
      <FiChevronDown className="w-4 h-4 text-foreground" />
    </button>
  )
}

// ── Main Page Component ────────────────────────────────────────────
export default function Page() {
  // ── Session & Message State ──────────────────────────────────────
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [showSampleData, setShowSampleData] = useState(false)
  const [showScrollButton, setShowScrollButton] = useState(false)
  const [retryMessage, setRetryMessage] = useState<string | null>(null)
  const [showActivityPanel, setShowActivityPanel] = useState(false)

  // ── Refs ─────────────────────────────────────────────────────────
  const chatEndRef = useRef<HTMLDivElement>(null)
  const chatContainerRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const shouldAutoScroll = useRef(true)

  // ── Derived State ────────────────────────────────────────────────
  const activeSession = sessions.find(s => s.id === activeSessionId) ?? null
  const currentMessages = activeSession?.messages ?? []
  const currentSessionId = activeSession?.sessionId ?? null

  // ── Agent Activity Monitoring ────────────────────────────────────
  const agentActivity = useLyzrAgentEvents(currentSessionId)

  // ── Sample Data Effect ───────────────────────────────────────────
  useEffect(() => {
    if (showSampleData && sessions.length === 0) {
      const sampleSessionId = crypto.randomUUID()
      const sampleSession: ChatSession = {
        id: 'sample-1',
        sessionId: sampleSessionId,
        title: 'Machine Learning Basics',
        messages: SAMPLE_MESSAGES,
        createdAt: Date.now() - 120000,
      }
      setSessions([sampleSession])
      setActiveSessionId('sample-1')
    }
    if (!showSampleData && sessions.length === 1 && sessions[0]?.id === 'sample-1') {
      setSessions([])
      setActiveSessionId(null)
    }
  }, [showSampleData])

  // ── Auto-scroll on new messages ──────────────────────────────────
  useEffect(() => {
    if (shouldAutoScroll.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [currentMessages.length, isLoading])

  // ── Scroll detection ─────────────────────────────────────────────
  const handleScroll = useCallback(() => {
    const container = chatContainerRef.current
    if (!container) return
    const { scrollTop, scrollHeight, clientHeight } = container
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 80
    shouldAutoScroll.current = isAtBottom
    setShowScrollButton(!isAtBottom && currentMessages.length > 0)
  }, [currentMessages.length])

  const scrollToBottom = useCallback(() => {
    shouldAutoScroll.current = true
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    setShowScrollButton(false)
  }, [])

  // ── Auto-resize textarea ─────────────────────────────────────────
  useEffect(() => {
    const ta = textareaRef.current
    if (ta) {
      ta.style.height = 'auto'
      ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`
    }
  }, [inputValue])

  // ── Create New Session ───────────────────────────────────────────
  const createNewSession = useCallback(() => {
    const id = crypto.randomUUID()
    const sessionId = crypto.randomUUID()
    const newSession: ChatSession = {
      id,
      sessionId,
      title: 'New Chat',
      messages: [],
      createdAt: Date.now(),
    }
    setSessions(prev => [newSession, ...prev])
    setActiveSessionId(id)
    setInputValue('')
    setRetryMessage(null)
    agentActivity.reset()
    textareaRef.current?.focus()
  }, [agentActivity])

  // ── Switch Session ───────────────────────────────────────────────
  const switchSession = useCallback((sessionId: string) => {
    setActiveSessionId(sessionId)
    setInputValue('')
    setRetryMessage(null)
    agentActivity.reset()
    shouldAutoScroll.current = true
    if (window.innerWidth < 768) {
      setSidebarOpen(false)
    }
  }, [agentActivity])

  // ── Send Message ─────────────────────────────────────────────────
  const sendMessage = useCallback(async (messageText?: string) => {
    const text = (messageText ?? inputValue).trim()
    if (!text || isLoading) return

    let targetSessionId = activeSessionId

    // Create a new session if none active
    if (!targetSessionId) {
      const id = crypto.randomUUID()
      const sessionId = crypto.randomUUID()
      const newSession: ChatSession = {
        id,
        sessionId,
        title: text.slice(0, 30) + (text.length > 30 ? '...' : ''),
        messages: [],
        createdAt: Date.now(),
      }
      setSessions(prev => [newSession, ...prev])
      setActiveSessionId(id)
      targetSessionId = id
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }

    // Update title from first message
    setSessions(prev =>
      prev.map(s => {
        if (s.id !== targetSessionId) return s
        const isFirst = s.messages.length === 0
        return {
          ...s,
          title: isFirst ? text.slice(0, 30) + (text.length > 30 ? '...' : '') : s.title,
          messages: [...s.messages, userMessage],
        }
      })
    )

    setInputValue('')
    setRetryMessage(null)
    setIsLoading(true)
    shouldAutoScroll.current = true

    // Get the session's sessionId for API call
    const session = sessions.find(s => s.id === targetSessionId)
    const apiSessionId = session?.sessionId ?? crypto.randomUUID()

    // Set processing for agent activity
    agentActivity.setProcessing(true)

    try {
      const result = await callAIAgent(text, AGENT_ID, { session_id: apiSessionId })

      let responseText = ''
      if (result.success) {
        responseText = result?.response?.result?.response || extractText(result.response) || 'No response received.'
      } else {
        responseText = result?.error || result?.response?.message || 'An error occurred. Please try again.'
      }

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: responseText,
        timestamp: Date.now(),
        error: !result.success,
      }

      setSessions(prev =>
        prev.map(s =>
          s.id === targetSessionId ? { ...s, messages: [...s.messages, assistantMessage] } : s
        )
      )

      if (!result.success) {
        setRetryMessage(text)
      }
    } catch {
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Network error. Please check your connection and try again.',
        timestamp: Date.now(),
        error: true,
      }

      setSessions(prev =>
        prev.map(s =>
          s.id === targetSessionId ? { ...s, messages: [...s.messages, errorMessage] } : s
        )
      )
      setRetryMessage(text)
    } finally {
      setIsLoading(false)
      agentActivity.setProcessing(false)
    }
  }, [inputValue, isLoading, activeSessionId, sessions, agentActivity])

  // ── Keyboard Handler ─────────────────────────────────────────────
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }, [sendMessage])

  // ── Delete Session ───────────────────────────────────────────────
  const deleteSession = useCallback((sessionIdToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setSessions(prev => prev.filter(s => s.id !== sessionIdToDelete))
    if (activeSessionId === sessionIdToDelete) {
      setActiveSessionId(null)
    }
  }, [activeSessionId])

  // ── Render ───────────────────────────────────────────────────────
  return (
    <div
      className="h-screen w-full flex font-sans overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, hsl(0 0% 99%) 0%, hsl(210 10% 98%) 35%, hsl(0 0% 98%) 70%, hsl(220 8% 99%) 100%)',
        letterSpacing: '-0.01em',
        lineHeight: '1.55',
      }}
    >
      {/* ── Mobile Sidebar Overlay ──────────────────────────────── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ─────────────────────────────────────────────── */}
      <aside
        className={cn(
          'fixed md:relative z-40 h-full flex flex-col border-r border-border/60 transition-all duration-300 ease-in-out',
          'bg-white/75 backdrop-blur-2xl',
          sidebarOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-72 md:w-0 md:-translate-x-0'
        )}
      >
        {sidebarOpen && (
          <div className="flex flex-col h-full w-72">
            {/* Sidebar Header */}
            <div className="flex items-center justify-between px-5 py-5">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">SimplChat</h1>
              <button
                onClick={() => setSidebarOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent transition-colors"
              >
                <FiX className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            {/* New Chat Button */}
            <div className="px-4 pb-3">
              <Button
                onClick={createNewSession}
                className="w-full justify-start gap-2 h-10 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
              >
                <FiPlus className="w-4 h-4" />
                New Chat
              </Button>
            </div>

            <Separator className="opacity-50" />

            {/* Session List */}
            <div className="flex-1 overflow-y-auto px-2 py-2">
              {sessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                  <FiMessageSquare className="w-8 h-8 text-muted-foreground/30 mb-3" />
                  <p className="text-xs text-muted-foreground/60">No conversations yet</p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  {sessions.map(session => (
                    <button
                      key={session.id}
                      onClick={() => switchSession(session.id)}
                      className={cn(
                        'w-full text-left px-3 py-2.5 rounded-xl transition-all duration-150 group flex items-start justify-between gap-2',
                        activeSessionId === session.id
                          ? 'bg-accent/80 shadow-sm'
                          : 'hover:bg-accent/40'
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{session.title}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{formatRelativeTime(session.createdAt)}</p>
                      </div>
                      <button
                        onClick={(e) => deleteSession(session.id, e)}
                        className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md flex items-center justify-center hover:bg-destructive/10 transition-all flex-shrink-0 mt-0.5"
                      >
                        <FiX className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                      </button>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Agent Info Footer */}
            <div className="border-t border-border/40 px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{AGENT_NAME}</p>
                  <p className="text-[10px] text-muted-foreground truncate">ID: {AGENT_ID.slice(0, 8)}...</p>
                </div>
              </div>
              {isLoading && (
                <div className="mt-1.5">
                  <Badge variant="secondary" className="text-[10px] h-5">Processing...</Badge>
                </div>
              )}
            </div>

            {/* Sample Data Toggle */}
            <div className="border-t border-border/40 px-4 py-3 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Sample Data</span>
              <button
                onClick={() => setShowSampleData(prev => !prev)}
                className={cn(
                  'relative w-9 h-5 rounded-full transition-colors duration-200',
                  showSampleData ? 'bg-primary' : 'bg-muted'
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200',
                    showSampleData ? 'translate-x-4' : 'translate-x-0'
                  )}
                />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* ── Main Chat Area ──────────────────────────────────────── */}
      <main className="flex-1 flex flex-col min-w-0 relative">
        {/* Top Bar */}
        <header className="flex items-center justify-between px-4 py-3 border-b border-border/40 bg-white/50 backdrop-blur-md">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-accent transition-colors"
              >
                <FiMenu className="w-5 h-5 text-foreground" />
              </button>
            )}
            <h2 className="text-sm font-medium text-foreground">
              {activeSession ? activeSession.title : 'SimplChat'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowActivityPanel(prev => !prev)}
              className="text-xs text-muted-foreground h-8 px-3"
            >
              {agentActivity.isConnected && (
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse" />
              )}
              Activity
            </Button>
            {!sidebarOpen && (
              <Button
                variant="ghost"
                size="sm"
                onClick={createNewSession}
                className="h-8 w-8 p-0"
              >
                <FiPlus className="w-4 h-4" />
              </Button>
            )}
          </div>
        </header>

        {/* Agent Activity Panel */}
        {showActivityPanel && (
          <div className="border-b border-border/40 max-h-64 overflow-y-auto bg-white/50 backdrop-blur-md">
            <AgentActivityPanel
              isConnected={agentActivity.isConnected}
              events={agentActivity.events}
              thinkingEvents={agentActivity.thinkingEvents}
              lastThinkingMessage={agentActivity.lastThinkingMessage}
              activeAgentId={agentActivity.activeAgentId}
              activeAgentName={agentActivity.activeAgentName}
              isProcessing={agentActivity.isProcessing}
              className="border-none"
            />
          </div>
        )}

        {/* Chat Messages Area */}
        <div
          ref={chatContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto"
        >
          {currentMessages.length === 0 && !isLoading ? (
            /* ── Empty State ──────────────────────────────────── */
            <div className="flex flex-col items-center justify-center h-full px-6 py-12">
              <div className="max-w-md text-center mb-10">
                <h2 className="text-2xl font-semibold text-foreground mb-2 tracking-tight">What can I help you with?</h2>
                <p className="text-sm text-muted-foreground">Start a conversation or pick a suggestion below.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
                {SUGGESTED_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => sendMessage(prompt.title)}
                    disabled={isLoading}
                    className="text-left px-4 py-3.5 rounded-2xl bg-white/75 backdrop-blur-md border border-white/20 shadow-sm hover:shadow-md hover:bg-white/90 transition-all duration-200 group"
                  >
                    <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{prompt.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{prompt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* ── Messages List ────────────────────────────────── */
            <div className="flex flex-col py-4 mx-auto w-full max-w-3xl">
              {currentMessages.map(msg => (
                <MessageBubble key={msg.id} message={msg} />
              ))}

              {isLoading && <TypingIndicator />}

              {retryMessage && !isLoading && (
                <div className="flex justify-center py-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => sendMessage(retryMessage)}
                    className="text-xs text-muted-foreground hover:text-foreground gap-1.5 h-8"
                  >
                    Retry last message
                  </Button>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        {/* Scroll-to-Bottom */}
        <ScrollToBottomButton onClick={scrollToBottom} visible={showScrollButton} />

        {/* ── Input Bar ───────────────────────────────────────── */}
        <div className="border-t border-border/30 bg-white/60 backdrop-blur-xl px-4 py-3">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 bg-white/80 backdrop-blur-md border border-border/50 rounded-2xl px-4 py-2 shadow-sm focus-within:shadow-md focus-within:border-border transition-all duration-200">
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your message..."
                rows={1}
                disabled={isLoading}
                className="flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none py-1.5 max-h-[140px] leading-relaxed"
              />
              <button
                onClick={() => sendMessage()}
                disabled={!inputValue.trim() || isLoading}
                className={cn(
                  'w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 flex-shrink-0 mb-0.5',
                  inputValue.trim() && !isLoading
                    ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                    : 'text-muted-foreground/30 cursor-not-allowed'
                )}
              >
                <FiSend className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground/40 text-center mt-2">Press Enter to send, Shift+Enter for new line</p>
          </div>
        </div>
      </main>
    </div>
  )
}
