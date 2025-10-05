'use client'

import { useState, useRef, useEffect } from 'react'

interface Message {
  id: string
  content: string
  role: 'user' | 'assistant'
  timestamp: Date
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [voiceError, setVoiceError] = useState<string>('')
  const retryTimerRef = useRef<number | null>(null)
  const [speechDisabled, setSpeechDisabled] = useState(false)
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const synthesisRef = useRef<SpeechSynthesisUtterance | null>(null)

  // Check for browser support
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hasSpeechRecognition = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window
      const hasSpeechSynthesis = 'speechSynthesis' in window
      setIsSupported(hasSpeechRecognition && hasSpeechSynthesis)
    }
  }, [])

  // Ensure we only render on the client to avoid hydration mismatch
  useEffect(() => {
    setMounted(true)
  }, [])

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`
    }
  }, [inputValue])

  const sendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      content: content.trim(),
      role: 'user',
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputValue('')
    setIsLoading(true)

    try {
      const response = await fetch('http://localhost:5678/webhook/chat-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: content.trim(),
          timestamp: new Date().toISOString()
        })
      })

      // Attempt to parse response as JSON if possible; fall back to text
      const contentType = response.headers.get('content-type') || ''
      let parsed: any = null
      let textBody = ''

      try {
        if (contentType.includes('application/json')) {
          parsed = await response.json()
        } else {
          textBody = await response.text()
        }
      } catch (e) {
        // If parsing fails, try text
        try { textBody = await response.text() } catch {}
      }

      if (!response.ok) {
        const errMsg = (parsed && (parsed.error || parsed.message || parsed.text)) || textBody || `HTTP error ${response.status}`
        throw new Error(errMsg)
      }

      // n8n often returns arrays of items or nested { json: { ... } }
      const extractReply = (data: any, fallbackText: string): string => {
        if (!data) return fallbackText
        // If n8n items array
        if (Array.isArray(data)) {
          const first = data[0]
          if (!first) return fallbackText
          // Common patterns: [{ json: { response: "..." } }]
          const fromJson = first.json && (first.json.response || first.json.message || first.json.text || first.json.answer || first.json.reply)
          if (typeof fromJson === 'string') return fromJson
          // Or direct value on first
          const direct = first.response || first.message || first.text || first.answer || first.reply
          if (typeof direct === 'string') return direct
        }
        // If wrapped under json
        if (data.json) {
          const fromJson = data.json.response || data.json.message || data.json.text || data.json.answer || data.json.reply
          if (typeof fromJson === 'string') return fromJson
        }
        // Direct fields
        const direct = data.response || data.message || data.text || data.answer || data.reply || data.data || data.result || data.output
        if (typeof direct === 'string') return direct
        // If object, try stringify
        if (typeof data === 'object') return JSON.stringify(data)
        return fallbackText
      }

      const replyText = extractReply(parsed, textBody || 'Sorry, I couldn\'t process your request.')

      // Debug in dev
      if (process.env.NODE_ENV !== 'production') {
        console.debug('Webhook response:', { status: response.status, contentType, parsed, textBody, replyText })
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: replyText,
        role: 'assistant',
        timestamp: new Date()
      }

      setMessages(prev => [...prev, assistantMessage])
      
      // Speak the response
      speakText(assistantMessage.content)
    } catch (error) {
      console.error('Error sending message:', error)
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: 'Sorry, I encountered an error. Please try again.',
        role: 'assistant',
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      // Cancel any ongoing speech
      window.speechSynthesis.cancel()
      
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 0.9
      utterance.pitch = 1
      utterance.volume = 0.8
      
      // Try to use a pleasant voice
      const voices = window.speechSynthesis.getVoices()
      const preferredVoice = voices.find(voice => 
        voice.lang.startsWith('en') && 
        (voice.name.includes('Google') || voice.name.includes('Microsoft'))
      )
      if (preferredVoice) {
        utterance.voice = preferredVoice
      }
      
      synthesisRef.current = utterance
      window.speechSynthesis.speak(utterance)
    }
  }

  const startVoiceRecording = async (attempt: number = 1) => {
    if (!isSupported || isRecording) return
    setVoiceError('')

    // Ensure secure context (required on most browsers except localhost)
    const isSecureContext = window.location.protocol === 'https:' || window.location.hostname === 'localhost'
    if (!isSecureContext) {
      setVoiceError('Voice input needs HTTPS or localhost. Please use https:// or run locally.')
      return
    }

    // Warm up microphone permission to avoid network errors due to blocked mic
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // Immediately stop tracks; we only needed permission
      stream.getTracks().forEach(t => t.stop())
    } catch (err) {
      console.error('Microphone permission error:', err)
      setVoiceError('Microphone permission denied. Please allow mic access and try again.')
      return
    }

    if (!navigator.onLine) {
      setVoiceError('You appear to be offline. Speech recognition requires an internet connection.')
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new SpeechRecognition()

    recognition.continuous = false
    recognition.interimResults = false
    recognition.lang = 'en-US'

    recognition.onstart = () => {
      setIsRecording(true)
    }

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      setInputValue(transcript)
      setIsRecording(false)
      recognition.stop()
    }

    recognition.onnomatch = () => {
      setVoiceError('Sorry, I could not understand. Please try again.')
    }

    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', (event as any).error)
      const err = (event as any).error
      if (err === 'network') {
        // Retry up to 2 times with backoff
        if (attempt < 3) {
          const delayMs = attempt === 1 ? 800 : 1600
          setVoiceError(`Speech service issue. Retrying (${attempt}/2)...`)
          try { recognition.abort() } catch {}
          if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current)
          retryTimerRef.current = window.setTimeout(() => {
            startVoiceRecording(attempt + 1)
          }, delayMs)
        } else {
          setVoiceError('Speech service unavailable. Voice input disabled. Check connection/permissions and click Try again.')
          setSpeechDisabled(true)
          setIsRecording(false)
        }
        return
      } else if (err === 'not-allowed' || err === 'service-not-allowed') {
        setVoiceError('Microphone not allowed. Enable mic permissions for this site.')
      } else if (err === 'no-speech' || err === 'audio-capture') {
        setVoiceError('No speech detected. Check your microphone and try again.')
      } else {
        setVoiceError('Voice input error. Please try again.')
      }
      try { recognition.abort() } catch {}
      setIsRecording(false)
    }

    recognition.onend = () => {
      setIsRecording(false)
    }

    recognitionRef.current = recognition

    // Safety watchdog: stop after 15s if no result
    const watchdog = setTimeout(() => {
      try { recognition.stop() } catch {}
    }, 15000)

    recognition.start()

    // Clear watchdog when finished
    const clearAll = () => clearTimeout(watchdog)
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      setInputValue(transcript)
      setIsRecording(false)
      clearAll()
      recognition.stop()
    }
    recognition.onend = () => {
      setIsRecording(false)
      clearAll()
    }
  }

  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
    setIsRecording(false)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage(inputValue)
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(inputValue)
    }
  }

  if (!mounted) {
    return null
  }

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h1>Chat Assistant</h1>
        <p style={{ fontSize: '0.9rem', opacity: 0.9, marginTop: '4px' }}>
          Ask me anything or use voice input
        </p>
      </div>

      <div className="messages-container">
        {messages.length === 0 && (
          <div style={{ 
            textAlign: 'center', 
            color: '#6b7280', 
            marginTop: '50px',
            fontSize: '0.95rem'
          }}>
            <p>👋 Hello! I'm your AI assistant.</p>
            <p style={{ marginTop: '8px' }}>Type a message or click the microphone to speak.</p>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={`message ${message.role}`}>
            <div className="message-avatar">
              {message.role === 'user' ? '👤' : '🤖'}
            </div>
            <div className="message-bubble">
              {message.content}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="message assistant">
            <div className="message-avatar">🤖</div>
            <div className="message-bubble">
              <div className="loading">
                <span>Thinking</span>
                <div className="loading-dots">
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="input-area">
        <div className="input-container">
          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message here..."
            className="message-input"
            rows={1}
            disabled={isLoading}
          />
          {voiceError && (
            <div style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '8px' }}>
              {voiceError}
            </div>
          )}
        </div>
        
        {isSupported && !speechDisabled && (
          <button
            type="button"
            onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
            className={`button voice-button ${isRecording ? 'recording' : ''}`}
            disabled={isLoading}
            title={isRecording ? 'Stop recording' : 'Start voice input'}
          >
            {isRecording ? '⏹️' : '🎤'}
          </button>
        )}
        {isSupported && speechDisabled && (
          <button
            type="button"
            onClick={() => { setSpeechDisabled(false); setVoiceError(''); startVoiceRecording(1) }}
            className="button voice-button"
            disabled={isLoading}
            title="Try to re-enable voice input"
          >
            🔄
          </button>
        )}
        
        <button
          type="submit"
          disabled={!inputValue.trim() || isLoading}
          className="button send-button"
          title="Send message"
        >
          ➤
        </button>
      </form>
    </div>
  )
}
