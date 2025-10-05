# Chat Assistant

A modern, responsive chat assistant web application built with Next.js 15 that connects to an n8n webhook. Features both text and voice input/output capabilities using free browser APIs.

## Features

- 💬 **Text Chat**: Send and receive messages via webhook
- 🎤 **Voice Input**: Speak messages using Web Speech API
- 🔊 **Voice Output**: Listen to responses using Speech Synthesis API
- 📱 **Responsive Design**: Works on desktop and mobile devices
- 🎨 **Modern UI**: Clean, ChatGPT-inspired interface
- ⚡ **Real-time**: Instant message sending and receiving

## Prerequisites

- Node.js 18+ installed
- n8n webhook running at `http://localhost:5678/webhook/chat-assistant`

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser

## Usage

### Text Chat
- Type your message in the input field at the bottom
- Press Enter or click the send button (➤) to send
- Messages are sent to your n8n webhook via POST request

### Voice Input
- Click the microphone button (🎤) to start recording
- Speak your message clearly
- The text will automatically appear in the input field
- Click the stop button (⏹️) or wait for automatic stop

### Voice Output
- Assistant responses are automatically read aloud
- Uses the browser's built-in text-to-speech
- Works with any modern browser that supports Speech Synthesis API

## Webhook Integration

The app sends POST requests to your n8n webhook with the following format:

```json
{
  "message": "User's message text",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

Expected response format:
```json
{
  "response": "Assistant's response text"
}
```

## Browser Support

- **Chrome/Edge**: Full support for voice features
- **Firefox**: Full support for voice features
- **Safari**: Full support for voice features
- **Mobile browsers**: Full support on modern mobile browsers

## Technical Details

- **Framework**: Next.js 15 with App Router
- **Styling**: CSS with modern gradients and animations
- **Voice APIs**: Web Speech API (SpeechRecognition + SpeechSynthesis)
- **HTTP Client**: Native fetch API
- **TypeScript**: Full type safety

## Customization

### Styling
Edit `app/globals.css` to customize colors, fonts, and layout.

### Webhook URL
Change the webhook URL in `app/page.tsx`:
```typescript
const response = await fetch('YOUR_WEBHOOK_URL', {
  // ... rest of the code
})
```

### Voice Settings
Modify voice parameters in the `speakText` function:
```typescript
utterance.rate = 0.9    // Speech rate (0.1 to 10)
utterance.pitch = 1     // Voice pitch (0 to 2)
utterance.volume = 0.8  // Volume (0 to 1)
```

## Deployment

This app can be deployed to any static hosting service:

1. Build the app:
```bash
npm run build
```

2. Deploy the `.next` folder to your hosting service

Popular options:
- Vercel (recommended for Next.js)
- Netlify
- GitHub Pages
- AWS S3 + CloudFront

## License

MIT License - feel free to use and modify as needed.
