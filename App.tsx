
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChatMessage, Correction } from './types';
import { GeminiTutorService } from './services/geminiService';
import { CorrectionList } from './components/CorrectionList';

const tutorService = new GeminiTutorService();
const STORAGE_KEY = 'lingo_ai_chat_history';
const TOPIC_KEY = 'lingo_ai_current_topic';

const TOPICS = [
  { id: 'general', name: 'General', nameAr: 'عام', icon: 'fa-comments', color: 'bg-slate-500' },
  { id: 'travel', name: 'Travel', nameAr: 'سفر', icon: 'fa-plane', color: 'bg-blue-500' },
  { id: 'work', name: 'Work & Career', nameAr: 'عمل', icon: 'fa-briefcase', color: 'bg-emerald-500' },
  { id: 'hobbies', name: 'Hobbies', nameAr: 'هوايات', icon: 'fa-palette', color: 'bg-purple-500' },
  { id: 'food', name: 'Food & Cooking', nameAr: 'طعام', icon: 'fa-utensils', color: 'bg-orange-500' },
  { id: 'tech', name: 'Technology', nameAr: 'تقنية', icon: 'fa-microchip', color: 'bg-cyan-500' },
];

// Helper functions for audio processing
function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const App: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeakingEnabled, setIsSpeakingEnabled] = useState(true);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [currentTopic, setCurrentTopic] = useState(TOPICS[0]);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentAudioSource = useRef<AudioBufferSourceNode | null>(null);
  const recognitionRef = useRef<any>(null);
  const accumulatedTranscriptRef = useRef<string>('');
  const isInitialMount = useRef(true);

  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  };

  const playResponseAudio = async (text: string, messageId: string) => {
    if (!isSpeakingEnabled) return;

    if (currentAudioSource.current) {
      currentAudioSource.current.stop();
    }

    setSpeakingMessageId(messageId);
    
    try {
      const base64Audio = await tutorService.generateSpeech(text);
      if (!base64Audio) {
        setSpeakingMessageId(null);
        return;
      }

      const ctx = initAudioContext();
      const audioBuffer = await decodeAudioData(
        decodeBase64(base64Audio),
        ctx,
        24000,
        1
      );

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      
      source.onended = () => {
        setSpeakingMessageId(null);
        currentAudioSource.current = null;
      };

      currentAudioSource.current = source;
      source.start();
    } catch (e) {
      console.error("Audio playback error", e);
      setSpeakingMessageId(null);
    }
  };

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    const savedTopicId = localStorage.getItem(TOPIC_KEY);
    const savedTopic = TOPICS.find(t => t.id === savedTopicId) || TOPICS[0];
    setCurrentTopic(savedTopic);
    tutorService.setTopic(savedTopic.name);

    const savedHistory = localStorage.getItem(STORAGE_KEY);
    if (savedHistory) {
      try {
        const parsed: ChatMessage[] = JSON.parse(savedHistory);
        const restored = parsed.map(m => ({
          ...m,
          timestamp: new Date(m.timestamp)
        }));
        setMessages(restored);
      } catch (e) {
        console.error("Failed to load history", e);
      }
    } else {
      startNewSession(savedTopic);
    }
    isInitialMount.current = false;
  }, []);

  useEffect(() => {
    if (isInitialMount.current) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    localStorage.setItem(TOPIC_KEY, currentTopic.id);
    scrollToBottom();
  }, [messages, currentTopic, scrollToBottom]);

  const startNewSession = (topic: typeof TOPICS[0]) => {
    const initialMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'model',
      content: `Hello! I am your English tutor. Today, let's practice speaking about "${topic.name}". How are you? Do you have any specific questions about this topic?`,
      explanationAr: `مرحباً! أنا معلمك للغة الإنجليزية. اليوم، دعنا نتمرن على التحدث حول موضوع "${topic.nameAr}". كيف حالك؟ هل لديك أي أسئلة محددة حول هذا الموضوع؟`,
      corrections: [],
      timestamp: new Date()
    };
    setMessages([initialMsg]);
  };

  const changeTopic = (topic: typeof TOPICS[0]) => {
    if (topic.id === currentTopic.id) return;
    
    if (window.confirm(`هل تريد تغيير الموضوع إلى "${topic.nameAr}"؟ سيؤدي هذا لبدء محادثة جديدة.`)) {
      setCurrentTopic(topic);
      tutorService.setTopic(topic.name);
      startNewSession(topic);
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    initAudioContext();

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setIsLoading(true);

    const result = await tutorService.sendMessage(text);

    const modelMsg: ChatMessage = {
      id: (Date.now() + 1).toString(),
      role: 'model',
      content: result.reply,
      explanationAr: result.explanation_ar,
      corrections: result.corrections,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, modelMsg]);
    setIsLoading(false);

    playResponseAudio(result.reply, modelMsg.id);
  };

  const resetChat = () => {
    if (window.confirm("هل أنت متأكد من رغبتك في حذف سجل المحادثة والبدء من جديد؟")) {
      startNewSession(currentTopic);
    }
  };

  const toggleVoiceRecognition = () => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      return;
    }

    if (!('webkitSpeechRecognition' in window)) {
      alert("عذراً، متصفحك لا يدعم خاصية التعرف على الصوت.");
      return;
    }

    const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    // تفعيل الوضع المستمر لكي لا يتوقف التسجيل تلقائياً
    recognition.continuous = true;
    recognition.interimResults = true;

    accumulatedTranscriptRef.current = '';

    recognition.onstart = () => {
      setIsListening(true);
      initAudioContext();
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      
      // إرسال النص فقط عند انتهاء التسجيل يدوياً ووجود نص
      if (accumulatedTranscriptRef.current.trim()) {
        handleSendMessage(accumulatedTranscriptRef.current);
        accumulatedTranscriptRef.current = '';
      }
    };

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      if (finalTranscript) {
        accumulatedTranscriptRef.current += (accumulatedTranscriptRef.current ? ' ' : '') + finalTranscript;
      }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech Recognition Error", event.error);
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  return (
    <div className="flex flex-col h-screen max-w-2xl mx-auto shadow-2xl bg-white border-x border-slate-200 relative overflow-hidden">
      
      {/* Dynamic Background */}
      <div className={`dynamic-bg ${isLoading ? 'bg-active-thinking' : ''} ${isListening ? 'bg-active-listening' : ''}`}>
          <div className="bg-blob blob-1"></div>
          <div className="bg-blob blob-2"></div>
      </div>

      {/* Header */}
      <header className="bg-gradient-to-r from-indigo-600 to-violet-700 text-white p-4 flex flex-col shadow-lg z-20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm border border-white/10">
              <i className="fas fa-headset text-xl"></i>
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-tight">LingoAI</h1>
              <p className="text-[10px] text-indigo-100 uppercase tracking-widest font-semibold opacity-80">English Voice Tutor</p>
            </div>
          </div>
          <div className="flex gap-1">
             <button 
               onClick={() => setIsSpeakingEnabled(!isSpeakingEnabled)} 
               className={`w-10 h-10 flex items-center justify-center rounded-full transition-all ${isSpeakingEnabled ? 'bg-white/20' : 'bg-red-500/20 text-red-100'}`}
               title={isSpeakingEnabled ? "إيقاف الصوت" : "تشغيل الصوت"}
             >
               <i className={`fas ${isSpeakingEnabled ? 'fa-volume-up' : 'fa-volume-mute'}`}></i>
             </button>
             <button onClick={resetChat} className="w-10 h-10 flex items-center justify-center hover:bg-white/10 rounded-full transition-colors" title="مسح السجل">
               <i className="fas fa-trash-alt text-sm"></i>
             </button>
          </div>
        </div>

        {/* Topic Selector Bar */}
        <div className="mt-4 overflow-x-auto hide-scrollbar flex gap-2 pb-1">
          {TOPICS.map((topic) => (
            <button
              key={topic.id}
              onClick={() => changeTopic(topic)}
              className={`flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-2 transition-all border ${
                currentTopic.id === topic.id 
                ? 'bg-white text-indigo-600 border-white shadow-md scale-105' 
                : 'bg-indigo-700/30 text-indigo-100 border-indigo-400/20 hover:bg-indigo-700/50'
              }`}
            >
              <i className={`fas ${topic.icon}`}></i>
              <span>{topic.nameAr}</span>
            </button>
          ))}
        </div>
      </header>

      {/* Chat Area */}
      <main 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6 chat-container bg-transparent relative z-10"
      >
        <div className="flex justify-center mb-4">
           <span className="bg-white/60 backdrop-blur-md text-slate-500 text-[10px] px-3 py-1 rounded-full border border-slate-200/50 uppercase tracking-wider font-bold shadow-sm">
             Current Topic: {currentTopic.name}
           </span>
        </div>

        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'} message-appear`}
          >
            <div className={`max-w-[88%] relative flex flex-col gap-2`}>
              <div className={`p-4 rounded-3xl shadow-sm backdrop-blur-sm ${
                msg.role === 'user' 
                ? 'bg-white/90 text-slate-800 rounded-tr-none border border-slate-200/50' 
                : 'bg-indigo-600/95 text-white rounded-tl-none border border-indigo-500/50 shadow-indigo-100'
              }`}>
                <div className="flex justify-between items-start gap-3">
                  <p className={`text-[15px] leading-relaxed whitespace-pre-wrap flex-1 ${msg.role === 'user' ? 'font-normal' : 'font-medium'}`}>
                    {msg.content}
                  </p>
                  {msg.role === 'model' && (
                    <button 
                      onClick={() => playResponseAudio(msg.content, msg.id)} 
                      className={`transition-all p-1 flex items-center justify-center ${
                        speakingMessageId === msg.id 
                        ? 'text-yellow-300 scale-125 animate-pulse' 
                        : 'text-indigo-200 hover:text-white'
                      }`}
                      title="استمع للرد"
                    >
                      <i className={`fas ${speakingMessageId === msg.id ? 'fa-waveform-lines' : 'fa-play-circle text-lg'}`}></i>
                    </button>
                  )}
                </div>
                
                {msg.explanationAr && (
                  <div className="mt-3 pt-3 border-t border-white/20 text-indigo-50 text-[13px] leading-relaxed font-light rtl">
                    {msg.explanationAr}
                  </div>
                )}
              </div>

              <span className={`text-[10px] text-slate-400 font-medium px-2 ${msg.role === 'user' ? 'text-left' : 'text-right'}`}>
                {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>

              {msg.role === 'model' && msg.corrections && msg.corrections.length > 0 && (
                <div className="message-appear anim-delay-200">
                  <CorrectionList corrections={msg.corrections} />
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-end message-appear">
            <div className="bg-indigo-50/80 backdrop-blur-md border border-indigo-100 p-4 rounded-3xl rounded-tl-none flex items-center gap-2 shadow-sm">
              <span className="text-xs text-indigo-400 font-semibold ml-1">LingoAI يفكر</span>
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce"></div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Input Area */}
      <footer className="p-4 bg-white/80 backdrop-blur-lg border-t border-slate-200/50 shadow-[0_-4px_30px_rgba(0,0,0,0.03)] relative z-20">
        {isListening && (
          <div className="absolute -top-12 left-0 right-0 flex justify-center pointer-events-none transition-all">
            <div className="bg-red-500 text-white text-[11px] px-5 py-2 rounded-full shadow-2xl flex items-center gap-3 animate-bounce">
              <div className="waveform-container">
                <div className="waveform-bar"></div>
                <div className="waveform-bar"></div>
                <div className="waveform-bar"></div>
                <div className="waveform-bar"></div>
              </div>
              <span className="font-bold tracking-wide mr-2">Listening... Tap STOP to send</span>
            </div>
          </div>
        )}

        <form 
          onSubmit={(e) => { e.preventDefault(); handleSendMessage(inputText); }}
          className="flex items-center gap-3"
        >
          <div className="relative flex-1 group">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isListening ? "Speak continuously..." : "Talk to me or type in English..."}
              className={`w-full pl-5 pr-14 py-3.5 bg-white/50 border rounded-2xl focus:outline-none transition-all placeholder:text-slate-400 ${
                isListening 
                ? 'border-red-400 ring-4 ring-red-500/10' 
                : 'border-slate-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-inner'
              }`}
              style={{ direction: 'ltr' }}
              disabled={isListening}
            />
            
            <div className="absolute right-1.5 top-1.5">
              <button
                type="button"
                onClick={toggleVoiceRecognition}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative z-10 ${
                  isListening 
                  ? 'bg-red-500 text-white shadow-xl shadow-red-200 ripple-btn' 
                  : 'bg-indigo-50 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-100'
                }`}
                title={isListening ? "إيقاف التسجيل وإرسال" : "بدء التسجيل المستمر"}
              >
                {isListening ? (
                  <i className="fas fa-stop text-sm"></i>
                ) : (
                  <i className="fas fa-microphone-lines"></i>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!inputText.trim() || isLoading || isListening}
            className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
              (!inputText.trim() || isLoading || isListening)
              ? 'bg-slate-100 text-slate-300 cursor-not-allowed' 
              : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200 active:scale-95'
            }`}
          >
            <i className={`fas fa-paper-plane ${isLoading ? 'animate-pulse' : ''}`}></i>
          </button>
        </form>
        
        <div className="flex justify-center items-center gap-2 mt-3 opacity-60">
           <div className={`w-1.5 h-1.5 rounded-full ${isSpeakingEnabled ? 'bg-green-500' : 'bg-slate-300'}`}></div>
           <p className="text-[10px] text-slate-500 font-medium text-center">
            {isListening ? 'Recording... Stop when finished' : (isSpeakingEnabled ? 'Voice feedback enabled' : 'Voice feedback muted')}
           </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
