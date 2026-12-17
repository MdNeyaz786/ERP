'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Trash2,
  Check,
  Edit3,
  Ban,
  Package,
  Building2,
  FileText,
  Boxes,
  Receipt,
  CreditCard,
  Phone,
  MapPin,
  User,
  ArrowRight,
  Truck,
  Clock,
  Share2,
  FileImage,
  Loader2,
  Plus,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { ThinkingOrb } from 'thinking-orbs';
import type { FormDraftData, FormItemDraft } from '@/lib/ai/tools';
import InvoicePreview from '@/components/templates/InvoicePreview';
import ChallanPreview from '@/components/templates/ChallanPreview';
import EstimatePreview from '@/components/templates/EstimatePreview';
import { getDocumentExportData } from '@/app/actions/documents';
import { formatDocumentFileName } from '@/lib/utils/documentNaming';
import { shareElementAsImage } from '@/lib/utils/exportImage';
import { toNaturalHinglishSpeech, getBestFemaleIndianVoice, devanagariToHinglish } from '@/lib/ai/speechPronunciation';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  draftForm?: FormDraftData | null;
  confirmedReceipt?: {
    documentNumber: string;
    documentId?: string;
    actionType?: string;
    viewUrl?: string;
    downloadPdfUrl?: string;
    message: string;
  } | null;
  isDenied?: boolean;
  pendingActionPrompt?: {
    partyName: string;
    items: Array<{ shade_code: string; quantity: number; item_category?: string }>;
    label: string;
  };
}

interface PendingWorkflow {
  type: 'CHALLAN_CREATION' | 'INVOICE_CREATION';
  partyName: string;
  items: Array<{
    shade_code: string;
    item_category?: string;
    quantity: number;
    price_per_unit?: number;
    gst_rate?: number;
  }>;
  timestamp: number;
  expiresAt: number;
}

// Clean inline Markdown Parser (**bold**, `code`, *italic*, and plain text)
function formatInlineText(text: string, isUser: boolean): React.ReactNode[] {
  const regex = /(\*\*[^*]+?\*\*|\*[^*]+?\*|`[^`]+?`)/g;
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // Bold: **something**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      const boldContent = part.slice(2, -2).trim();
      return (
        <strong
          key={idx}
          className={isUser ? 'font-black text-white' : 'font-bold text-gray-900 dark:text-zinc-100'}
        >
          {boldContent}
        </strong>
      );
    }

    // Italic: *something*
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2 && !part.startsWith('**')) {
      const italicContent = part.slice(1, -1).trim();
      return (
        <em key={idx} className={isUser ? 'italic text-white' : 'italic text-zinc-300'}>
          {italicContent}
        </em>
      );
    }

    // Code: `code`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const codeContent = part.slice(1, -1);
      return (
        <code
          key={idx}
          className={`px-1 py-0.5 rounded font-mono text-[11px] ${
            isUser
              ? 'bg-blue-700/80 text-white'
              : 'bg-gray-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400 font-semibold'
          }`}
        >
          {codeContent}
        </code>
      );
    }

    // Clean any stray asterisks that failed to pair
    const cleanPlain = part.replace(/\*\*/g, '');
    return <span key={idx}>{cleanPlain}</span>;
  });
}

// Formats multi-line AI responses with clean lists and bold emphasis
function FormattedMessage({ text, isUser }: { text: string; isUser: boolean }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim();
        const isBullet =
          trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ');
        const cleanLine = isBullet ? trimmed.replace(/^[•\-\*]\s*/, '') : line;

        if (isBullet) {
          return (
            <div key={lineIdx} className="flex items-start gap-1.5 pl-0.5">
              <span className={`select-none shrink-0 ${isUser ? 'text-blue-200' : 'text-blue-500'}`}>
                •
              </span>
              <span className="flex-1 leading-relaxed">
                {formatInlineText(cleanLine, isUser)}
              </span>
            </div>
          );
        }

        if (trimmed.length === 0) {
          return <div key={lineIdx} className="h-1" />;
        }

        return (
          <p key={lineIdx} className="leading-relaxed">
            {formatInlineText(line, isUser)}
          </p>
        );
      })}
    </div>
  );
}

// Helper to get cohesive card metadata and icons
function getActionMeta(actionType: string) {
  switch (actionType) {
    case 'OUTWARD_CHALLAN':
      return { title: 'Delivery Challan Draft', icon: FileText, color: 'text-blue-400' };
    case 'OUTWARD_INVOICE':
      return { title: 'Tax Invoice & Challan Draft', icon: Receipt, color: 'text-indigo-400' };
    case 'SALES_ESTIMATE':
      return { title: 'Sales Estimate Quotation', icon: Package, color: 'text-amber-400' };
    case 'CREATE_ITEM':
      return { title: 'New Item Creation & Setup', icon: Package, color: 'text-sky-400' };
    case 'INWARD_STOCK':
      return { title: 'Stock Inward (Restock)', icon: Boxes, color: 'text-emerald-400' };
    case 'CREATE_PARTY':
      return { title: 'New Customer Registration', icon: Building2, color: 'text-purple-400' };
    case 'RECORD_PAYMENT':
      return { title: 'Customer Payment Receipt', icon: CreditCard, color: 'text-emerald-400' };
    default:
      return { title: 'Document Draft', icon: FileText, color: 'text-zinc-400' };
  }
}

// Extract expiration timestamp directly from signed base64url action token
function getDraftExpiresAt(token?: string): number | null {
  if (!token) return null;
  try {
    const payloadPart = token.split('.')[0];
    if (!payloadPart) return null;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = atob(base64);
    const parsed = JSON.parse(jsonStr);
    return typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null;
  } catch {
    return null;
  }
}

export default function AIAssistantWidget() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = mounted ? resolvedTheme === 'dark' : true;

  // Live ticker to update current time every 5 seconds for auto-expiring drafts
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 5000);
    return () => clearInterval(interval);
  }, []);
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome_1',
      sender: 'assistant',
      text: 'Namaste! Main Floor Book ka Voice Assistant hoon. Aap bol ke ya likh ke bata sakte hain — jaise: "FP412 ka kitna stock hai?", "Sharma ji ko 10 piece ka challan bana do", ya "Naya client add karo".',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStepLabel, setCurrentStepLabel] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);

  // Document Sharing State
  const [openShareMenuMsgId, setOpenShareMenuMsgId] = useState<string | null>(null);
  const [isSharingDoc, setIsSharingDoc] = useState(false);
  const [hiddenShareData, setHiddenShareData] = useState<{ type: string; data: any; filename: string } | null>(null);
  const hiddenShareRenderRef = useRef<HTMLDivElement>(null);
  const pdfBlobCacheRef = useRef<Record<string, Blob>>({});

  // Close share menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (!e.target || !(e.target as HTMLElement).closest('.share-menu-container')) {
        setOpenShareMenuMsgId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Background pre-fetch PDF blobs so that when user clicks "Share PDF",
  // it triggers the browser's native share sheet instantly with zero async delay!
  useEffect(() => {
    messages.forEach((msg) => {
      const url = msg.confirmedReceipt?.viewUrl || msg.confirmedReceipt?.downloadPdfUrl;
      if (url && !pdfBlobCacheRef.current[url]) {
        fetch(url)
          .then((res) => (res.ok ? res.blob() : null))
          .then((blob) => {
            if (blob) {
              pdfBlobCacheRef.current[url] = blob;
            }
          })
          .catch(() => {});
      }
    });
  }, [messages]);

  const handleShareDocument = async (receipt: any, format: 'png' | 'pdf') => {
    setIsSharingDoc(true);
    try {
      const pdfUrl = receipt.viewUrl || receipt.downloadPdfUrl;
      const docNum = receipt.documentNumber || 'Document';
      const cleanDocNum = docNum.replace(/[\/\\?%*:|"<>]/g, '_');
      const fullUrl = pdfUrl
        ? (pdfUrl.startsWith('http') ? pdfUrl : `${window.location.origin}${pdfUrl}`)
        : '';

      if (format === 'pdf') {
        if (!pdfUrl) throw new Error('PDF URL missing');

        // Check if pre-cached blob is already in memory for instant zero-latency share
        let blob = pdfBlobCacheRef.current[pdfUrl];
        if (!blob) {
          const res = await fetch(pdfUrl);
          if (res.ok) {
            blob = await res.blob();
            pdfBlobCacheRef.current[pdfUrl] = blob;
          }
        }

        let file: File | null = null;
        if (blob) {
          file = new File([blob], `${cleanDocNum}.pdf`, { type: 'application/pdf' });
        }

        let shared = false;
        // 1. Try native file sharing in browser's inbuilt share popup
        if (file && typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: docNum,
              text: `Floor Book Document: ${docNum}`,
            });
            shared = true;
          } catch (shareErr: any) {
            if (shareErr?.name === 'AbortError') return;
            console.warn('Native file share failed, falling back to native link share:', shareErr);
          }
        }

        // 2. If file share failed or was challenged by browser, trigger native link share
        if (!shared && typeof navigator !== 'undefined' && navigator.share && fullUrl) {
          try {
            await navigator.share({
              title: docNum,
              text: `Floor Book Document: ${docNum}`,
              url: fullUrl,
            });
            shared = true;
          } catch (shareErr: any) {
            if (shareErr?.name === 'AbortError') return;
            console.warn('Native link share rejected:', shareErr);
          }
        }

        // 3. Fallback: Trigger direct file download
        if (!shared && blob) {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${cleanDocNum}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        }
      } else {
        // PNG format
        let docType: 'challan' | 'invoice' | 'estimate' = 'challan';
        if (receipt.actionType === 'OUTWARD_INVOICE' || receipt.viewUrl?.includes('/invoices/')) {
          docType = 'invoice';
        } else if (receipt.actionType === 'SALES_ESTIMATE' || receipt.viewUrl?.includes('/estimates/')) {
          docType = 'estimate';
        }

        let docId = receipt.documentId;
        if (!docId && receipt.viewUrl) {
          const parts = receipt.viewUrl.split('/');
          if (parts.length >= 4) {
            docId = parts[3];
          }
        }

        if (!docId) {
          throw new Error('Document ID not found for PNG generation');
        }

        const exportData = await getDocumentExportData(docType, docId);
        setHiddenShareData(exportData);

        // Allow preview DOM to mount
        await new Promise((r) => setTimeout(r, 120));

        if (hiddenShareRenderRef.current) {
          const rawName = exportData.filename || cleanDocNum;
          const cleanBase = formatDocumentFileName(docType, rawName);
          await shareElementAsImage(hiddenShareRenderRef.current, cleanBase, 'png', {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            shareText: `Floor Book Document: ${docNum}`,
          });
        }
        setHiddenShareData(null);
      }
      setOpenShareMenuMsgId(null);
    } catch (err: any) {
      console.warn('Share operation handled:', err);
      // Never show a disruptive alert popup to the user
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        console.error('Share error:', err);
      }
    } finally {
      setIsSharingDoc(false);
      setHiddenShareData(null);
    }
  };

  // Maximum messages/responses to store per user session
  const MAX_PERSISTED_MESSAGES = 50;

  // Persist speaker option in localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('floorbook_ai_voice_enabled');
      if (saved !== null) {
        setIsVoiceEnabled(saved === 'true');
      }
    } catch {}
  }, []);

  // 1. Cross-Session / Page Reload Persistence (up to 50 messages)
  useEffect(() => {
    try {
      const saved = localStorage.getItem('floorbook_ai_chat_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed.slice(-MAX_PERSISTED_MESSAGES));
        }
      }
    } catch {}

    // Cross-device sync from Supabase DB endpoint
    fetch('/api/ai/chat-history')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.messages && Array.isArray(data.messages) && data.messages.length > 0) {
          const synced = data.messages.slice(-MAX_PERSISTED_MESSAGES);
          setMessages(synced);
          try {
            localStorage.setItem('floorbook_ai_chat_history', JSON.stringify(synced));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  // 2. Save to local storage on message update (capped at 50)
  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (messages.length > 0) {
      try {
        localStorage.setItem(
          'floorbook_ai_chat_history',
          JSON.stringify(messages.slice(-MAX_PERSISTED_MESSAGES))
        );
      } catch {}
    }
  }, [messages]);

  const toggleVoice = () => {
    setIsVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('floorbook_ai_voice_enabled', String(next));
      } catch {}
      if (!next && typeof window !== 'undefined') {
        stopSpeaking();
      }
      return next;
    });
  };

  // Direct editing state for draft forms
  const [editingDrafts, setEditingDrafts] = useState<
    Record<
      string,
      {
        isEditing: boolean;
        items?: FormItemDraft[];
        shadeCode?: string;
        groupName?: string;
        hsnCode?: string;
        shipToData?: {
          name: string;
          mobile: string;
          address: string;
        };
        partyData?: {
          party_name: string;
          phone: string;
          address: string;
          gstin: string;
          state: string;
        };
        paymentData?: {
          amount: number;
          payment_mode: string;
          notes: string;
        };
      }
    >
  >({});
  const [confirmingDraftId, setConfirmingDraftId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<{ msgId: string; error: string } | null>(null);
  const [pendingWorkflow, setPendingWorkflow] = useState<PendingWorkflow | null>(null);

  // Load and validate pending workflow from localStorage (1-hour TTL)
  useEffect(() => {
    try {
      const saved = localStorage.getItem('floorbook_ai_pending_workflow');
      if (saved) {
        const parsed: PendingWorkflow = JSON.parse(saved);
        if (parsed.expiresAt && Date.now() < parsed.expiresAt) {
          setPendingWorkflow(parsed);
        } else {
          localStorage.removeItem('floorbook_ai_pending_workflow');
        }
      }
    } catch (e) {
      console.warn('Failed to load pending workflow buffer:', e);
    }
  }, []);

  const savePendingWorkflow = (wf: Omit<PendingWorkflow, 'timestamp' | 'expiresAt'>) => {
    const fullWf: PendingWorkflow = {
      ...wf,
      timestamp: Date.now(),
      expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour TTL
    };
    setPendingWorkflow(fullWf);
    try {
      localStorage.setItem('floorbook_ai_pending_workflow', JSON.stringify(fullWf));
    } catch (e) {}
  };

  const clearPendingWorkflow = () => {
    setPendingWorkflow(null);
    try {
      localStorage.removeItem('floorbook_ai_pending_workflow');
    } catch (e) {}
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const hasSpeechResultRef = useRef(false);
  const speechTranscriptRef = useRef('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const speechQueueRef = useRef<string[]>([]);
  const speechActiveUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechCancelledRef = useRef(false);

  // Auto-scroll to bottom of conversation
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, currentStepLabel]);

  // Check speech recognition support
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SR) {
        setSpeechSupported(false);
      }
    }
  }, []);

  const stopSpeaking = () => {
    speechCancelledRef.current = true;
    speechQueueRef.current = [];
    speechActiveUtteranceRef.current = null;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  };

  const splitSpeechIntoChunks = (text: string, maxLen = 160): string[] => {
    const sentences = text.split(/(?<=[.!?।,\n])\s+/).filter(Boolean);
    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      if (sentence.length <= maxLen) {
        if ((current + ' ' + sentence).trim().length <= maxLen) {
          current = (current + ' ' + sentence).trim();
        } else {
          if (current) chunks.push(current);
          current = sentence;
        }
      } else {
        if (current) {
          chunks.push(current);
          current = '';
        }
        const words = sentence.split(/\s+/);
        for (const word of words) {
          if ((current + ' ' + word).trim().length <= maxLen) {
            current = (current + ' ' + word).trim();
          } else {
            if (current) chunks.push(current);
            current = word;
          }
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  };

  // Text to Speech playback with Indian Female Voice, Natural Phonetics & Chunked Queue
  const speakText = (text: string) => {
    if (!isVoiceEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;

    try {
      stopSpeaking();
      speechCancelledRef.current = false;

      // Transliterate Hinglish words ('ghar' -> 'घर', 'challan' -> 'चालान') for 100% natural Indian pronunciation
      const cleanPhonetic = toNaturalHinglishSpeech(text);
      if (!cleanPhonetic) return;

      const chunks = splitSpeechIntoChunks(cleanPhonetic, 160);
      if (chunks.length === 0) return;

      speechQueueRef.current = chunks;
      const femaleVoice = getBestFemaleIndianVoice();

      const speakNextChunk = () => {
        if (speechCancelledRef.current || speechQueueRef.current.length === 0) {
          speechActiveUtteranceRef.current = null;
          return;
        }

        const nextChunk = speechQueueRef.current.shift()!;
        const utterance = new SpeechSynthesisUtterance(nextChunk);
        utterance.lang = 'hi-IN';
        utterance.rate = 1.0;
        utterance.pitch = 1.05; // Slightly warmer female pitch
        if (femaleVoice) {
          utterance.voice = femaleVoice;
        }

        utterance.onend = () => {
          if (!speechCancelledRef.current) {
            speakNextChunk();
          }
        };
        utterance.onerror = () => {
          if (!speechCancelledRef.current) {
            speakNextChunk();
          }
        };

        // Keep strong reference so Chrome/Safari GC doesn't kill utterance mid-speech
        speechActiveUtteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      };

      speakNextChunk();
    } catch (e) {
      console.warn('Speech synthesis failed:', e);
    }
  };

  const stopAllRecording = async () => {
    // 1. Stop SpeechRecognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    // 2. Stop MediaRecorder (which will trigger Whisper transcribe if Web Speech didn't catch text)
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }

    // 3. Stop hardware audio tracks
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setIsListening(false);
  };

  const toggleListening = async () => {
    if (typeof window === 'undefined') return;

    setMicPermissionDenied(false);

    if (isListening) {
      // Instantly reflect UI change — no lag on click
      setIsListening(false);
      stopAllRecording();
      return;
    }

    try {
      // 1. Request microphone permission via getUserMedia — this triggers Chrome's native permission popup
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_err_${Date.now()}`,
            sender: 'assistant' as const,
            text: '⚠️ Aapke browser me microphone support nahi hai. Kripya Google Chrome ya Microsoft Edge use karein.',
          },
        ]);
        return;
      }

      let stream: MediaStream;
      try {
        // This is THE call that triggers Chrome's native "Allow / Block" permission popup
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
      } catch (err: any) {
        console.warn('[Mic Error]', err.name, err.message);

        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          // User clicked "Block" or permission was already blocked
          setMicPermissionDenied(true);
        } else if (err.name === 'NotFoundError') {
          // No microphone hardware detected on this device
          setMessages((prev) => [
            ...prev,
            {
              id: `msg_err_${Date.now()}`,
              sender: 'assistant' as const,
              text: '🎤 Koi microphone detect nahi hua. Kripya headset ya external mic lagakar dubara try karein.',
            },
          ]);
        } else if (err.name === 'NotReadableError' || err.name === 'AbortError') {
          // Mic is being used by another app or hardware error
          setMessages((prev) => [
            ...prev,
            {
              id: `msg_err_${Date.now()}`,
              sender: 'assistant' as const,
              text: '🎤 Microphone kisi doosre app me busy hai ya hardware error hai. Doosre apps (Zoom, Meet, Teams) band karke try karein.',
            },
          ]);
        } else {
          // Unknown error — show the actual error name for debugging
          setMessages((prev) => [
            ...prev,
            {
              id: `msg_err_${Date.now()}`,
              sender: 'assistant' as const,
              text: `🎤 Mic error: ${err.name} — ${err.message}. Console me details dekhein.`,
            },
          ]);
        }
        return;
      }

      // Mic hardware successfully unlocked! Chrome popup was accepted.
      setMicPermissionDenied(false);
      setIsListening(true);
      hasSpeechResultRef.current = false;
      speechTranscriptRef.current = '';
      audioChunksRef.current = [];

      // 2. Start robust MediaRecorder (Works everywhere including Chrome, Safari, Edge, Brave)
      try {
        const mimeType =
          typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

        const mediaRecorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          // If Web Speech API already transcribed text, no need to call Whisper
          if (hasSpeechResultRef.current && speechTranscriptRef.current.trim()) {
            return;
          }

          // Otherwise, send recorded voice to Groq Whisper for 100% accurate transcription
          if (audioChunksRef.current.length > 0) {
            try {
              setIsTranscribing(true);
              const blob = new Blob(audioChunksRef.current, {
                type: mimeType || 'audio/webm',
              });
              const fd = new FormData();
              fd.append('file', blob, 'audio.webm');

              const res = await fetch('/api/ai/transcribe', {
                method: 'POST',
                body: fd,
              });

              if (res.ok) {
                const data = await res.json();
                if (data.text && data.text.trim()) {
                  setInputText(data.text.trim());
                }
              }
            } catch (transcribeErr) {
              console.warn('Whisper transcribe error:', transcribeErr);
            } finally {
              setIsTranscribing(false);
            }
          }
        };

        mediaRecorderRef.current = mediaRecorder;
        mediaRecorder.start(250);
      } catch (mrErr) {
        console.warn('MediaRecorder init failed, falling back:', mrErr);
      }

      // 3. Simultaneously launch Web Speech Recognition for live word streaming if browser allows
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          if (recognitionRef.current) {
            try {
              recognitionRef.current.abort();
            } catch {}
          }

          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = 'hi-IN';

          recognition.onresult = (event: any) => {
            let fullTranscript = '';
            for (let i = 0; i < event.results.length; i++) {
              fullTranscript += event.results[i][0].transcript;
            }
            if (fullTranscript) {
              hasSpeechResultRef.current = true;
              speechTranscriptRef.current = fullTranscript;
              setInputText(fullTranscript);
            }
          };

          recognition.onerror = (event: any) => {
            console.log('[Web Speech non-critical]:', event.error);
            // We NEVER set micPermissionDenied here — MediaRecorder is active and working.
          };

          recognition.onend = () => {
            // Handled when user toggles mic off
          };

          recognitionRef.current = recognition;
          stopSpeaking();
          recognition.start();
        } catch (srErr) {
          console.log('[SpeechRecognition start bypassed, using MediaRecorder]:', srErr);
        }
      }
    } catch (err: any) {
      console.warn('Speech start error:', err);
      setIsListening(false);
    }
  };

  // Send message and stream live tool execution steps via SSE
  const handleSendMessage = async (textToSend?: string) => {
    const rawText = (textToSend || inputText).trim();
    if (!rawText || isProcessing) return;

    // Convert any Devanagari Hindi words into natural phonetic Hinglish on send
    // (e.g. "घर" -> "ghar", "चालान" -> "challan") while keeping English words untouched
    const text = devanagariToHinglish(rawText);

    if (isListening) {
      setIsListening(false);
      stopAllRecording();
    }

    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      text,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText('');
    setIsProcessing(true);
    setCurrentStepLabel(null);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          message: text,
          history: messages.map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text,
          })),
        }),
      });

      if (res.status === 401) {
        throw new Error('Unauthorized: Session expire ho gaya hai ya aap logged in nahi hain.');
      }

      if (!res.ok) {
        let errJson: any = {};
        try {
          errJson = await res.json();
        } catch {}
        throw new Error(errJson.error || 'Server error occurred');
      }

      const contentType = res.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finalData: any = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const cleanLine = line.trim();
            if (!cleanLine.startsWith('data:')) continue;
            const jsonStr = cleanLine.replace(/^data:\s*/, '').trim();
            if (!jsonStr) continue;

            try {
              const event = JSON.parse(jsonStr);
              if (event.type === 'step') {
                setCurrentStepLabel(event.label || 'Processing...');
              } else if (event.type === 'done') {
                finalData = event;
                setCurrentStepLabel(null);
              } else if (event.type === 'error') {
                throw new Error(event.error || 'Error processing request');
              }
            } catch (pErr) {
              console.warn('Failed to parse SSE line:', pErr);
            }
          }
        }

        if (finalData) {
          if (finalData.pendingWorkflow) {
            savePendingWorkflow(finalData.pendingWorkflow);
          }
          if (finalData.draftForm && (finalData.draftForm.actionType === 'OUTWARD_CHALLAN' || finalData.draftForm.actionType === 'OUTWARD_INVOICE')) {
            clearPendingWorkflow();
          }

          const assistantMessage: Message = {
            id: `msg_${Date.now()}_ai`,
            sender: 'assistant',
            text: finalData.replyText || 'Done.',
            draftForm: finalData.draftForm || null,
          };

          setMessages((prev) => [...prev, assistantMessage]);

          if (finalData.draftForm) {
            initializeDraftEditing(assistantMessage.id, finalData.draftForm);
          }

          if (finalData.spokenText) {
            speakText(finalData.spokenText);
          }
        }
      } else {
        const data = await res.json();
        if (data.pendingWorkflow) {
          savePendingWorkflow(data.pendingWorkflow);
        }
        if (data.draftForm && (data.draftForm.actionType === 'OUTWARD_CHALLAN' || data.draftForm.actionType === 'OUTWARD_INVOICE')) {
          clearPendingWorkflow();
        }

        const assistantMessage: Message = {
          id: `msg_${Date.now()}_ai`,
          sender: 'assistant',
          text: data.replyText || 'Done.',
          draftForm: data.draftForm || null,
        };

        setMessages((prev) => [...prev, assistantMessage]);

        if (data.draftForm) {
          initializeDraftEditing(assistantMessage.id, data.draftForm);
        }

        if (data.spokenText) {
          speakText(data.spokenText);
        }
      }
    } catch (error: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_err`,
          sender: 'assistant',
          text: `⚠️ Maaf kijiye: ${error.message || 'Kuch gadbad ho gayi. Dobara try karein.'}`,
        },
      ]);
    } finally {
      setIsProcessing(false);
      setCurrentStepLabel(null);
    }
  };

  const initializeDraftEditing = (msgId: string, draft: FormDraftData) => {
    setEditingDrafts((prev) => ({
      ...prev,
      [msgId]: {
        isEditing: false,
        items: draft.items ? JSON.parse(JSON.stringify(draft.items)) : undefined,
        shadeCode: draft.items?.[0]?.shade_code || draft.shade_code || '',
        groupName: draft.items?.[0]?.group_name || draft.group_name || 'Fluted Panel',
        hsnCode: draft.hsn_code || draft.items?.[0]?.hsn_sac || '',
        shipToData: {
          name: draft.ship_to_name || draft.party_name || '',
          mobile: draft.ship_to_mobile || draft.party_phone || '',
          address: draft.ship_to_address || draft.party_address || '',
        },
        partyData:
          draft.actionType === 'CREATE_PARTY'
            ? {
                party_name: draft.party_name || '',
                phone: draft.party_phone || '',
                address: draft.party_address || '',
                gstin: '',
                state: 'Haryana',
              }
            : undefined,
        paymentData:
          draft.actionType === 'RECORD_PAYMENT'
            ? {
                amount: draft.grand_total || 0,
                payment_mode: draft.payment_mode || 'CASH',
                notes: draft.notes || '',
              }
            : undefined,
      },
    }));
  };

  const handleConfirmAction = async (msgId: string, draftForm: FormDraftData) => {
    setConfirmingDraftId(msgId);
    setConfirmError(null);

    try {
      const editState = editingDrafts[msgId];
      let modifiedPayload: any = undefined;

      if (editState) {
        if (draftForm.actionType === 'CREATE_ITEM') {
          const shade = (editState.shadeCode || draftForm.shade_code || editState.items?.[0]?.shade_code || '').trim().toUpperCase();
          const group = (editState.groupName || draftForm.group_name || editState.items?.[0]?.group_name || 'Fluted Panel').trim();
          const hsn = (editState.hsnCode !== undefined ? editState.hsnCode : (draftForm.hsn_code || '')).trim();
          modifiedPayload = {
            shade_code: shade,
            group_name: group,
            hsn_code: hsn,
            hsn_sac: hsn,
            items: (editState.items || draftForm.items || []).map((i) => ({
              group_name: group || i.group_name,
              shade_code: shade || i.shade_code,
              item_category: i.item_category,
              accessory_name: i.accessory_name,
              quantity: i.quantity,
              price_per_unit: i.price_per_unit,
              total_amount: i.quantity * i.price_per_unit,
              hsn_sac: hsn,
            })),
          };
        } else if (draftForm.actionType === 'OUTWARD_CHALLAN' || draftForm.actionType === 'OUTWARD_INVOICE') {
          const shipTo = editState.shipToData;
          modifiedPayload = {
            ship_to_name: shipTo?.name || draftForm.ship_to_name || draftForm.party_name || '',
            ship_to_mobile: shipTo?.mobile || draftForm.ship_to_mobile || draftForm.party_phone || '',
            ship_to_address: shipTo?.address || draftForm.ship_to_address || draftForm.party_address || '',
            items: (editState.items || draftForm.items || []).map((i) => ({
              group_name: i.group_name,
              shade_code: i.shade_code,
              item_category: i.item_category,
              accessory_name: i.accessory_name,
              quantity: i.quantity,
              available_pcs: i.available_pcs,
              price_per_unit: i.price_per_unit,
              gst_rate: i.gst_rate ?? 18,
              hsn_sac: i.hsn_sac || '',
              total_amount: i.quantity * i.price_per_unit,
            })),
          };
        } else if (draftForm.actionType === 'SALES_ESTIMATE') {
          modifiedPayload = {
            items: (editState.items || draftForm.items || []).map((i) => ({
              name: i.name,
              shade_code: i.shade_code,
              group_name: i.group_name,
              item_category: i.item_category,
              accessory_name: i.accessory_name,
              quantity: i.quantity,
              price_per_unit: i.price_per_unit,
              gst_rate: i.gst_rate ?? 18,
              hsn_sac: i.hsn_sac || '',
              unit: i.unit || 'PCS',
              is_custom: i.is_custom,
            })),
          };
        } else if (editState.items && editState.items.length > 0) {
          modifiedPayload = {
            items: editState.items.map((i) => ({
              group_name: i.group_name,
              shade_code: i.shade_code,
              item_category: i.item_category,
              accessory_name: i.accessory_name,
              quantity: i.quantity,
              price_per_unit: i.price_per_unit,
              total_amount: i.quantity * i.price_per_unit,
            })),
          };
        } else if (editState.partyData && draftForm.actionType === 'CREATE_PARTY') {
          modifiedPayload = {
            party_name: editState.partyData.party_name,
            phone: editState.partyData.phone,
            address: editState.partyData.address,
            gstin: editState.partyData.gstin,
            state: editState.partyData.state,
          };
        } else if (editState.paymentData && draftForm.actionType === 'RECORD_PAYMENT') {
          modifiedPayload = {
            amount: editState.paymentData.amount,
            payment_mode: editState.paymentData.payment_mode,
            notes: editState.paymentData.notes,
          };
        }
      }

      const res = await fetch('/api/ai/confirm-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionToken: draftForm.actionToken,
          modifiedData: modifiedPayload,
        }),
      });

      const resData = await res.json();

      if (!res.ok || !resData.success) {
        throw new Error(resData.error || 'Action execution failed');
      }

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === msgId) {
            return {
              ...msg,
              draftForm: null,
              confirmedReceipt: {
                documentNumber: resData.documentNumber,
                documentId: resData.documentId,
                actionType: resData.actionType || draftForm.actionType,
                viewUrl: resData.viewUrl,
                downloadPdfUrl: resData.downloadPdfUrl,
                message: resData.message || `${resData.documentNumber} create ho gaya hai.`,
              },
            };
          }
          return msg;
        })
      );

      // Check if newly created party completes an active pending buffer
      if (
        draftForm.actionType === 'CREATE_PARTY' &&
        pendingWorkflow &&
        pendingWorkflow.expiresAt > Date.now()
      ) {
        const newlyCreatedParty =
          resData.documentNumber ||
          editState?.partyData?.party_name ||
          draftForm.party_name ||
          'Customer';
        const itemsSummary = pendingWorkflow.items
          .map((i) => `${i.shade_code} (${i.quantity} pcs)`)
          .join(', ');

        const followUpMsg: Message = {
          id: `msg_${Date.now()}_buffer`,
          sender: 'assistant',
          text: `🎉 Ab **${newlyCreatedParty}** register ho gaye hain!\nKya unke liye buffer me saved order (**${itemsSummary}**) ka Delivery Challan draft kar du?`,
          pendingActionPrompt: {
            partyName: newlyCreatedParty,
            items: pendingWorkflow.items,
            label: `Haan, ${newlyCreatedParty} ka Challan Banao`,
          },
        };
        setMessages((prev) => [...prev, followUpMsg]);
        clearPendingWorkflow();
      }

      if (draftForm.actionType === 'OUTWARD_CHALLAN' || draftForm.actionType === 'OUTWARD_INVOICE') {
        clearPendingWorkflow();
      }

      speakText(`${resData.documentNumber} kamyabi se ban gaya hai.`);
    } catch (err: any) {
      setConfirmError({ msgId, error: err.message || 'Action execution failed' });
    } finally {
      setConfirmingDraftId(null);
    }
  };

  const handleDenyAction = (msgId: string) => {
    if (confirmingDraftId === msgId) return;
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id === msgId) {
          return {
            ...msg,
            draftForm: null,
            isDenied: true,
          };
        }
        return msg;
      })
    );
    speakText('Draft cancel kar diya gaya hai.');
  };

  const handleToggleEdit = (msgId: string, draft?: FormDraftData) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId];
      if (!curr) {
        if (!draft) return prev;
        return {
          ...prev,
          [msgId]: {
            isEditing: true,
            items: draft.items ? JSON.parse(JSON.stringify(draft.items)) : undefined,
            shadeCode: draft.items?.[0]?.shade_code || draft.shade_code || '',
            groupName: draft.items?.[0]?.group_name || draft.group_name || 'Fluted Panel',
            hsnCode: draft.hsn_code || draft.items?.[0]?.hsn_sac || '',
            shipToData: {
              name: draft.ship_to_name || draft.party_name || '',
              mobile: draft.ship_to_mobile || draft.party_phone || '',
              address: draft.ship_to_address || draft.party_address || '',
            },
            partyData:
              draft.actionType === 'CREATE_PARTY'
                ? {
                    party_name: draft.party_name || '',
                    phone: draft.party_phone || '',
                    address: draft.party_address || '',
                    gstin: '',
                    state: 'Haryana',
                  }
                : undefined,
            paymentData:
              draft.actionType === 'RECORD_PAYMENT'
                ? {
                    amount: draft.grand_total || 0,
                    payment_mode: draft.payment_mode || 'CASH',
                    notes: draft.notes || '',
                  }
                : undefined,
          },
        };
      }
      return {
        ...prev,
        [msgId]: {
          ...curr,
          isEditing: !curr.isEditing,
        },
      };
    });
  };

  const updateDraftHsnCode = (msgId: string, val: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      return {
        ...prev,
        [msgId]: {
          ...curr,
          hsnCode: val,
        },
      };
    });
  };

  const updateDraftShipTo = (
    msgId: string,
    field: 'name' | 'mobile' | 'address',
    val: string
  ) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      const shipToData = curr.shipToData || { name: '', mobile: '', address: '' };
      return {
        ...prev,
        [msgId]: {
          ...curr,
          shipToData: {
            ...shipToData,
            [field]: val,
          },
        },
      };
    });
  };

  const handleItemGstChange = (msgId: string, index: number, gstRate: number) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      if (currentItems[index]) {
        const taxable = Math.round(currentItems[index].quantity * currentItems[index].price_per_unit * 100) / 100;
        const taxAmt = Math.round(taxable * (gstRate / 100) * 100) / 100;
        currentItems[index] = {
          ...currentItems[index],
          gst_rate: gstRate,
          total_amount: Math.round((taxable + taxAmt) * 100) / 100,
        };
      }
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: currentItems,
        },
      };
    });
  };

  const handleItemNameChange = (msgId: string, index: number, name: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      if (currentItems[index]) {
        currentItems[index] = {
          ...currentItems[index],
          name,
        };
      }
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: currentItems,
        },
      };
    });
  };

  const handleAddCustomItem = (msgId: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      const newItem: FormItemDraft = {
        name: 'Custom Item / Service',
        shade_code: 'CUSTOM',
        item_category: 'Custom',
        group_name: 'Custom / Service',
        quantity: 1,
        available_pcs: 0,
        price_per_unit: 0,
        gst_rate: 18,
        total_amount: 0,
        unit: 'PCS',
        is_custom: true,
      };
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: [...currentItems, newItem],
        },
      };
    });
  };

  const handleItemHsnChange = (msgId: string, index: number, hsn: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      if (currentItems[index]) {
        currentItems[index] = {
          ...currentItems[index],
          hsn_sac: hsn,
        };
      }
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: currentItems,
        },
      };
    });
  };

  const handleRemoveItem = (msgId: string, index: number) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      if (currentItems.length <= 1) return prev;
      currentItems.splice(index, 1);
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: currentItems,
        },
      };
    });
  };

  const updateDraftShadeCode = (msgId: string, val: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      const newShade = val.toUpperCase();
      const updatedItems = curr.items
        ? curr.items.map((it) => ({ ...it, shade_code: newShade }))
        : undefined;
      return {
        ...prev,
        [msgId]: {
          ...curr,
          shadeCode: newShade,
          items: updatedItems,
        },
      };
    });
  };

  const updateDraftGroupName = (msgId: string, val: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      const updatedItems = curr.items
        ? curr.items.map((it) => ({ ...it, group_name: val }))
        : undefined;
      return {
        ...prev,
        [msgId]: {
          ...curr,
          groupName: val,
          items: updatedItems,
        },
      };
    });
  };

  const handleItemFieldChange = (
    msgId: string,
    index: number,
    field: 'quantity' | 'price_per_unit',
    value: number
  ) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const currentItems = [...(prev[msgId]?.items || [])];
      if (currentItems[index]) {
        const newQty = field === 'quantity' ? value : currentItems[index].quantity;
        const newRate = field === 'price_per_unit' ? value : currentItems[index].price_per_unit;
        const gstRate = currentItems[index].gst_rate ?? 0;
        const taxable = Math.round(newQty * newRate * 100) / 100;
        const taxAmt = Math.round(taxable * (gstRate / 100) * 100) / 100;
        const total = Math.round((taxable + taxAmt) * 100) / 100;

        currentItems[index] = {
          ...currentItems[index],
          [field]: value,
          total_amount: total,
        };
      }
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          items: currentItems,
        },
      };
    });
  };

  const updatePartyField = (msgId: string, field: string, val: string) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      const partyData = curr.partyData || {
        party_name: '',
        phone: '',
        address: '',
        gstin: '',
        state: 'Haryana',
      };
      return {
        ...prev,
        [msgId]: {
          ...curr,
          partyData: {
            ...partyData,
            [field]: val,
          },
        },
      };
    });
  };

  const updatePaymentField = (msgId: string, field: string, val: any) => {
    if (confirmingDraftId === msgId) return;
    setEditingDrafts((prev) => {
      const curr = prev[msgId] || { isEditing: true };
      const paymentData = curr.paymentData || {
        amount: 0,
        payment_mode: 'CASH',
        notes: '',
      };
      return {
        ...prev,
        [msgId]: {
          ...curr,
          paymentData: {
            ...paymentData,
            [field]: val,
          },
        },
      };
    });
  };

  return (
    <>
      {/* ── 1. Floating AI Launcher Trigger (Bottom Right - Hidden) ───── */}
      {!isOpen && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          className="hidden fixed bottom-5 right-5 z-50 items-center gap-2"
          aria-hidden="true"
        >
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="group relative flex items-center gap-2 px-4 py-2 bg-black hover:bg-zinc-950 text-white rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.8),0_0_12px_rgba(255,255,255,0.12)] hover:shadow-[0_4px_24px_rgba(0,0,0,0.9),0_0_18px_rgba(255,255,255,0.22)] transition-all cursor-pointer border border-white/20 hover:border-white/40 active:scale-95"
            title="Floor Book AI Voice Assistant"
          >
            <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-white/25 via-zinc-400/15 to-white/20 opacity-50 blur-[2px] group-hover:opacity-90 transition duration-300" />
            <div className="relative flex items-center gap-2 font-medium text-xs sm:text-sm tracking-tight text-white">
              <div className="shrink-0 drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]">
                <ThinkingOrb
                  state={isListening ? 'listening' : isProcessing ? 'working' : 'breathing'}
                  size={20}
                  speed={1}
                  theme="dark"
                  color="#ffffff"
                  dotSize={2.0}
                />
              </div>
              <span className="text-white font-semibold">Floor Book AI</span>
            </div>
          </button>
        </motion.div>
      )}

      {/* ── 2. All-in-One Floating AI Panel (Drawer / Modal) ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-[18px] right-2 sm:bottom-5 sm:right-5 w-[calc(100vw-1rem)] sm:w-[440px] h-[86dvh] sm:h-[630px] max-h-[calc(100dvh-28px)] sm:max-h-[92vh] bg-white dark:bg-[#0c1017] border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-2xl z-50 flex flex-col overflow-hidden backdrop-blur-xl"
          >
            {/* Header: Crisp, Sleek without blurry smudges */}
            <div className="px-4 py-3 bg-white dark:bg-[#0d1117] text-gray-900 dark:text-white flex items-center justify-between border-b border-gray-200 dark:border-zinc-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700/60 flex items-center justify-center overflow-hidden shadow-inner">
                  <ThinkingOrb
                    state={isListening ? 'listening' : isProcessing ? 'solving' : 'connecting'}
                    size={20}
                    speed={1}
                    theme={isDark ? 'dark' : 'light'}
                    color={isDark ? '#ffffff' : '#18181b'}
                    dotSize={2.0}
                  />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-gray-900 dark:text-white tracking-wide flex items-center gap-1.5">
                    Floor Book AI
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  </h3>
                  <p className="text-[10px] text-gray-500 dark:text-zinc-400 font-medium">ERP Voice & Chat Assistant</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {/* Voice Speaker Toggle */}
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isVoiceEnabled ? 'text-blue-500 hover:bg-gray-100 dark:hover:bg-zinc-800' : 'text-gray-400 dark:text-zinc-500 hover:bg-gray-100 dark:hover:bg-zinc-800'
                  }`}
                  title={isVoiceEnabled ? 'Voice output on' : 'Voice output muted'}
                >
                  {isVoiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>

                {/* Clear Chat */}
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem('floorbook_ai_chat_history');
                      fetch('/api/ai/chat-history', { method: 'DELETE' }).catch(() => {});
                    } catch {}
                    setMessages([
                      {
                        id: 'reset_1',
                        sender: 'assistant',
                        text: 'Chat reset ho gaya hai. Aap naya kaam bol sakte hain.',
                      },
                    ]);
                  }}
                  className="p-1.5 text-gray-400 dark:text-zinc-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  title="Clear chat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsOpen(false);
                  }}
                  className="p-1.5 text-gray-400 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Conversation Feed */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs bg-slate-50 dark:bg-[#070b12]">
              {(() => {
                let lastUserMsgIndex = -1;
                for (let i = messages.length - 1; i >= 0; i--) {
                  if (messages[i].sender === 'user') {
                    lastUserMsgIndex = i;
                    break;
                  }
                }

                return messages.map((msg, idx) => {
                  const isUser = msg.sender === 'user';
                  const draft = msg.draftForm;
                  const receipt = msg.confirmedReceipt;
                  const editing = editingDrafts[msg.id];
                  const activeItems = editing?.items || draft?.items || [];
                  const grandTotal = activeItems.reduce((acc, i) => acc + (i.total_amount || 0), 0);
                  const totalQty = activeItems.reduce((acc, i) => acc + (i.quantity || 0), 0);
                  const meta = draft ? getActionMeta(draft.actionType) : null;
                  const MetaIcon = meta?.icon || FileText;
                  const isConfirming = confirmingDraftId === msg.id;
                  const isOutwardDoc = draft?.actionType === 'OUTWARD_CHALLAN' || draft?.actionType === 'OUTWARD_INVOICE';
                  const stockExceededItem = isOutwardDoc
                    ? activeItems.find((it) => it.available_pcs !== undefined && it.available_pcs >= 0 && it.quantity > it.available_pcs)
                    : null;
                  const hasStockError = Boolean(stockExceededItem);

                  // 10-minute expiry detection
                  const draftExpiresAt = draft ? (draft.expiresAt || getDraftExpiresAt(draft.actionToken)) : null;
                  const isDraftExpired = Boolean(
                    draft &&
                    draftExpiresAt &&
                    currentTime >= draftExpiresAt
                  );

                  // Superseded check: If a newer user prompt has arrived after this draft was generated, close it
                  const isDraftSuperseded = Boolean(
                    draft &&
                    !receipt &&
                    !msg.isDenied &&
                    idx < lastUserMsgIndex
                  );

                  // Active card is ONLY open if from current prompt, not expired, and not confirmed/denied
                  const isDraftActive = Boolean(
                    draft &&
                    meta &&
                    !receipt &&
                    !msg.isDenied &&
                    !isDraftExpired &&
                    !isDraftSuperseded
                  );

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
                    >
                      {/* Chat Bubble with Markdown/Bold Support */}
                      <div
                        className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                          isUser
                            ? 'bg-blue-600 dark:bg-blue-600 text-white rounded-br-xs font-medium shadow-md shadow-blue-950/30'
                            : 'bg-white dark:bg-[#11151f] border border-gray-200/90 dark:border-zinc-800 text-gray-900 dark:text-zinc-100 rounded-bl-xs shadow-xs'
                        }`}
                      >
                        <FormattedMessage text={msg.text} isUser={isUser} />
                      </div>

                      {/* Interactive Resume Buffer Prompt */}
                      {msg.pendingActionPrompt && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const pName = msg.pendingActionPrompt?.partyName;
                              const items = msg.pendingActionPrompt?.items || [];
                              const itemsStr = items
                                .map((i) => `${i.quantity} piece ${i.shade_code}`)
                                .join(', ');
                              const promptText = `${pName} ko ${itemsStr} ka challan bana do`;
                              setInputText(promptText);
                              handleSendMessage(promptText);
                            }}
                            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 shadow-md shadow-blue-950/40 transition-all cursor-pointer active:scale-95"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{msg.pendingActionPrompt.label}</span>
                            <ArrowRight className="w-3 h-3 ml-0.5" />
                          </button>
                        </div>
                      )}

                      {/* ── Modern Obsidian / FinTech Confirmation Card ── */}
                      {isDraftActive && draft && meta && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98, y: 6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="w-full max-w-[98%] bg-white dark:bg-[#0c1017] border border-gray-200 dark:border-zinc-800 rounded-2xl p-4 shadow-lg shadow-gray-200/50 dark:shadow-xl space-y-3.5 mt-1 backdrop-blur-md"
                      >
                        {/* Form Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-zinc-800/80">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-zinc-800/90 border border-gray-200 dark:border-zinc-700/70 flex items-center justify-center">
                              <MetaIcon className={`w-3.5 h-3.5 ${meta.color}`} />
                            </div>
                            <div>
                              <h4 className="text-xs font-bold text-gray-900 dark:text-zinc-100 tracking-tight">
                                {meta.title}
                              </h4>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            Needs Approval
                          </span>
                        </div>

                        {/* Fields wrapped in fieldset to lock all inputs when confirming */}
                        <fieldset
                          disabled={isConfirming}
                          className={`space-y-3.5 transition-opacity ${
                            isConfirming ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          {/* Customer / Party details banner for Challan, Invoice, Estimate */}
                        {draft.party_name && draft.actionType !== 'CREATE_PARTY' && (
                          <div className="rounded-xl bg-gray-50 dark:bg-zinc-800/40 border border-gray-200 dark:border-zinc-800 divide-y divide-gray-200 dark:divide-zinc-800/60 overflow-hidden">
                            {/* Bill To Info */}
                            <div className="p-2.5 text-[11px] space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1">
                                  <User className="w-3 h-3" /> Bill To
                                </span>
                                {draft.vehicle_no && (
                                  <span className="text-[9px] font-mono text-gray-500 dark:text-zinc-400 flex items-center gap-1">
                                    🚗 {draft.vehicle_no}
                                  </span>
                                )}
                              </div>

                              <div className="text-gray-700 dark:text-zinc-300 flex items-center justify-between text-[11px]">
                                <div className="truncate">
                                  <span className="font-semibold text-gray-900 dark:text-white">
                                    {draft.party_name}
                                  </span>
                                  {draft.party_address && (
                                    <span className="text-gray-500 dark:text-zinc-400 text-[10px] ml-1.5 truncate">
                                      • {draft.party_address}
                                    </span>
                                  )}
                                </div>
                                {draft.party_phone && (
                                  <span className="text-[10px] font-mono text-gray-500 dark:text-zinc-400 shrink-0 ml-2 flex items-center gap-1">
                                    <Phone className="w-2.5 h-2.5 text-gray-400 dark:text-zinc-500 inline" /> {draft.party_phone}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Ship To Section (for Challan & Invoice) */}
                            {(draft.actionType === 'OUTWARD_CHALLAN' || draft.actionType === 'OUTWARD_INVOICE') && (
                              <div className="p-2.5 bg-gray-100/60 dark:bg-zinc-950/40 text-[11px] space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                    <Truck className="w-3 h-3" /> Ship To
                                  </span>
                                  <span className="text-[9px] text-gray-500 dark:text-zinc-500">
                                    {editing?.isEditing ? 'Editable' : 'Default: Bill To Profile'}
                                  </span>
                                </div>

                                {editing?.isEditing ? (
                                  <div className="grid grid-cols-2 gap-2 pt-1">
                                    <div>
                                      <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                        Recipient Name
                                      </label>
                                      <input
                                        type="text"
                                        value={editing.shipToData?.name ?? (draft.ship_to_name || draft.party_name || '')}
                                        onChange={(e) => updateDraftShipTo(msg.id, 'name', e.target.value)}
                                        placeholder="Person / Site Name"
                                        className="w-full px-2 py-1 bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded text-xs text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                        Site Mobile
                                      </label>
                                      <input
                                        type="text"
                                        value={editing.shipToData?.mobile ?? (draft.ship_to_mobile || draft.party_phone || '')}
                                        onChange={(e) => updateDraftShipTo(msg.id, 'mobile', e.target.value)}
                                        placeholder="10-digit mobile"
                                        className="w-full px-2 py-1 bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                                      />
                                    </div>
                                    <div className="col-span-2">
                                      <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                        Delivery Site Address
                                      </label>
                                      <input
                                        type="text"
                                        value={editing.shipToData?.address ?? (draft.ship_to_address || draft.party_address || '')}
                                        onChange={(e) => updateDraftShipTo(msg.id, 'address', e.target.value)}
                                        placeholder="Site physical address for delivery"
                                        className="w-full px-2 py-1 bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded text-xs text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-gray-700 dark:text-zinc-300 flex items-center justify-between text-[11px]">
                                    <div className="truncate">
                                      <span className="font-semibold text-gray-900 dark:text-white">
                                        {editing?.shipToData?.name || draft.ship_to_name || draft.party_name}
                                      </span>
                                      {(editing?.shipToData?.address || draft.ship_to_address) && (
                                        <span className="text-gray-500 dark:text-zinc-400 text-[10px] ml-1.5 truncate">
                                          • {editing?.shipToData?.address || draft.ship_to_address}
                                        </span>
                                      )}
                                    </div>
                                    {(editing?.shipToData?.mobile || draft.ship_to_mobile) && (
                                      <span className="text-[10px] font-mono text-gray-500 dark:text-zinc-400 shrink-0 ml-2 flex items-center gap-1">
                                        <Phone className="w-2.5 h-2.5 text-gray-400 dark:text-zinc-500 inline" /> {editing?.shipToData?.mobile || draft.ship_to_mobile}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* ── CARD TYPE 1: CREATE_PARTY (Modern Contact Profile) ── */}
                        {draft.actionType === 'CREATE_PARTY' && (
                          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/30 border border-gray-200 dark:border-zinc-700/40 space-y-2.5">
                            {editing?.isEditing ? (
                              <div className="space-y-2">
                                <div>
                                  <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                    Customer / Party Name
                                  </label>
                                  <input
                                    type="text"
                                    value={editing.partyData?.party_name || ''}
                                    onChange={(e) => updatePartyField(msg.id, 'party_name', e.target.value)}
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                      Mobile Phone
                                    </label>
                                    <input
                                      type="text"
                                      value={editing.partyData?.phone || ''}
                                      onChange={(e) => updatePartyField(msg.id, 'phone', e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-mono text-gray-900 dark:text-zinc-200 focus:outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                      State
                                    </label>
                                    <input
                                      type="text"
                                      value={editing.partyData?.state || ''}
                                      onChange={(e) => updatePartyField(msg.id, 'state', e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs text-gray-900 dark:text-zinc-200 focus:outline-none focus:border-blue-500"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                    Address / Location
                                  </label>
                                  <input
                                    type="text"
                                    value={editing.partyData?.address || ''}
                                    onChange={(e) => updatePartyField(msg.id, 'address', e.target.value)}
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs text-gray-900 dark:text-zinc-200 focus:outline-none focus:border-blue-500"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                    GSTIN (Optional)
                                  </label>
                                  <input
                                    type="text"
                                    value={editing.partyData?.gstin || ''}
                                    onChange={(e) => updatePartyField(msg.id, 'gstin', e.target.value.toUpperCase())}
                                    placeholder="15-character GSTIN"
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-mono uppercase text-gray-900 dark:text-zinc-200 focus:outline-none focus:border-blue-500"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                                      <Building2 className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <p className="text-xs font-bold text-gray-900 dark:text-white tracking-tight">
                                        {draft.party_name}
                                      </p>
                                      <span className="text-[9px] text-gray-500 dark:text-zinc-400">New Client</span>
                                    </div>
                                  </div>
                                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-gray-200 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 font-medium border border-gray-300 dark:border-zinc-700/60">
                                    Haryana
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-gray-200 dark:border-zinc-800/80 text-[11px]">
                                  {draft.party_phone && (
                                    <div className="flex items-center gap-2 text-gray-700 dark:text-zinc-300">
                                      <Phone className="w-3.5 h-3.5 text-gray-400 dark:text-zinc-500 shrink-0" />
                                      <span className="font-mono">{draft.party_phone}</span>
                                    </div>
                                  )}
                                  {draft.party_address && (
                                    <div className="flex items-center gap-2 text-gray-600 dark:text-zinc-400">
                                      <MapPin className="w-3.5 h-3.5 text-gray-400 dark:text-zinc-500 shrink-0" />
                                      <span>{draft.party_address}</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* ── CARD TYPE 2: RECORD_PAYMENT (FinTech Cash Receipt) ── */}
                        {draft.actionType === 'RECORD_PAYMENT' && (
                          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/30 border border-gray-200 dark:border-zinc-700/40 space-y-2.5">
                            {editing?.isEditing ? (
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 block mb-1">
                                    Amount (₹)
                                  </label>
                                  <input
                                    type="number"
                                    value={editing.paymentData?.amount || 0}
                                    onChange={(e) => updatePaymentField(msg.id, 'amount', Math.max(1, parseInt(e.target.value) || 0))}
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-xs font-mono font-bold text-gray-900 dark:text-white"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 block mb-1">
                                    Payment Mode
                                  </label>
                                  <select
                                    value={editing.paymentData?.payment_mode || 'CASH'}
                                    onChange={(e) => updatePaymentField(msg.id, 'payment_mode', e.target.value)}
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-xs text-gray-900 dark:text-white"
                                  >
                                    <option value="CASH">CASH</option>
                                    <option value="UPI">UPI</option>
                                    <option value="BANK">BANK</option>
                                    <option value="CHEQUE">CHEQUE</option>
                                  </select>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-gray-500 dark:text-zinc-400">Received Amount</span>
                                  <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                                    ₹{draft.grand_total?.toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-200 dark:border-zinc-800/80">
                                  <span className="text-gray-500 dark:text-zinc-500">Method</span>
                                  <span className="font-semibold px-2 py-0.5 rounded bg-gray-200 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-zinc-200 uppercase text-[10px]">
                                    {draft.payment_mode || 'CASH'}
                                  </span>
                                </div>
                              </>
                            )}
                            {draft.notes && (
                              <p className="text-[10px] text-gray-500 dark:text-zinc-500 italic pt-1 border-t border-gray-200 dark:border-zinc-800/80">
                                {draft.notes}
                              </p>
                            )}
                          </div>
                        )}

                        {/* ── CARD TYPE 3: INWARD_STOCK (Stock Transformation) ── */}
                        {draft.actionType === 'INWARD_STOCK' && activeItems.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/30 border border-gray-200 dark:border-zinc-700/40 space-y-2.5">
                            {activeItems.map((item, idx) => (
                              <div key={idx} className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40">
                                      {item.shade_code}
                                    </span>
                                    <span className="text-[10px] text-gray-600 dark:text-zinc-400">{item.item_category}</span>
                                  </div>
                                  <span className="text-[10px] text-gray-500 dark:text-zinc-500">Group: {item.group_name}</span>
                                </div>

                                {editing?.isEditing ? (
                                  <div className="grid grid-cols-2 gap-2 pt-1">
                                    <div>
                                      <label className="text-[9px] text-gray-500 dark:text-zinc-400 block mb-1">
                                        Inward Quantity (Pcs)
                                      </label>
                                      <input
                                        type="number"
                                        value={item.quantity}
                                        onChange={(e) =>
                                          handleItemFieldChange(msg.id, idx, 'quantity', Math.max(1, parseInt(e.target.value) || 0))
                                        }
                                        className="w-full px-2 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-xs font-mono font-bold text-gray-900 dark:text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[9px] text-gray-500 dark:text-zinc-400 block mb-1">
                                        Unit Rate (₹)
                                      </label>
                                      <input
                                        type="number"
                                        value={item.price_per_unit}
                                        onChange={(e) =>
                                          handleItemFieldChange(msg.id, idx, 'price_per_unit', parseFloat(e.target.value) || 0)
                                        }
                                        className="w-full px-2 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-xs font-mono font-bold text-gray-900 dark:text-white"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between text-xs pt-1.5 border-t border-gray-200 dark:border-zinc-800/80">
                                    <span className="text-gray-600 dark:text-zinc-400">
                                      Adding <strong className="text-gray-900 dark:text-white">{item.quantity} pcs</strong>
                                    </span>
                                    <span className="font-mono text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
                                      {item.available_pcs} pcs <ArrowRight className="w-3 h-3" /> <strong className="text-emerald-700 dark:text-emerald-300">{item.available_pcs + item.quantity} pcs</strong>
                                    </span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* ── CARD TYPE 4: CREATE_ITEM (New Item Creation & Setup) ── */}
                        {draft.actionType === 'CREATE_ITEM' && activeItems.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800/30 border border-gray-200 dark:border-zinc-700/40 space-y-3">
                            {editing?.isEditing ? (
                              <div className="space-y-2 pb-2.5 border-b border-gray-200 dark:border-zinc-800">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                                    Item Specifications
                                  </span>
                                  <span className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-900/60">
                                    Editing Item
                                  </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                      Shade / Code
                                    </label>
                                    <input
                                      type="text"
                                      value={editing.shadeCode ?? (activeItems[0]?.shade_code || '')}
                                      onChange={(e) => updateDraftShadeCode(msg.id, e.target.value)}
                                      placeholder="e.g. NA420"
                                      className="w-full px-2 py-1.5 bg-white dark:bg-zinc-950 border border-sky-300 dark:border-sky-800/70 rounded-lg text-xs font-mono font-bold text-sky-600 dark:text-sky-300 focus:outline-none focus:border-sky-500 uppercase tracking-wide"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                      Product Group
                                    </label>
                                    <input
                                      type="text"
                                      value={editing.groupName ?? (activeItems[0]?.group_name || '')}
                                      onChange={(e) => updateDraftGroupName(msg.id, e.target.value)}
                                      placeholder="e.g. NA Panels"
                                      className="w-full px-2 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-sky-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-1">
                                      HSN Code (Opt)
                                    </label>
                                    <input
                                      type="text"
                                      value={editing.hsnCode ?? (draft.hsn_code || '')}
                                      onChange={(e) => updateDraftHsnCode(msg.id, e.target.value)}
                                      placeholder="Optional HSN"
                                      className="w-full px-2 py-1.5 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-mono text-gray-900 dark:text-zinc-200 focus:outline-none focus:border-sky-500"
                                    />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-zinc-800">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono font-bold text-sm text-sky-600 dark:text-sky-400 px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/50">
                                    {editing?.shadeCode || activeItems[0]?.shade_code}
                                  </span>
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-gray-200 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 border border-gray-300 dark:border-zinc-700/60 font-medium">
                                    {editing?.groupName || activeItems[0]?.group_name}
                                  </span>
                                  {(editing?.hsnCode || draft.hsn_code) && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-gray-100 dark:bg-zinc-800/80 text-gray-600 dark:text-zinc-400 border border-gray-200 dark:border-zinc-700/50 font-mono">
                                      HSN: {editing?.hsnCode || draft.hsn_code}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-900/60">
                                  New Item Registration
                                </span>
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider px-1">
                                <span>Category Setup</span>
                                <span>Initial Stock</span>
                              </div>

                              <div className="divide-y divide-gray-200 dark:divide-zinc-800/70 rounded-xl border border-gray-200 dark:border-zinc-800/80 bg-white dark:bg-zinc-950/40 overflow-hidden">
                                {activeItems.map((item, idx) => (
                                  <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-semibold text-gray-800 dark:text-zinc-200">
                                        {item.item_category}
                                      </span>
                                    </div>

                                    {editing?.isEditing ? (
                                      <div className="flex items-center gap-2">
                                        <div className="w-20">
                                          <input
                                            type="number"
                                            value={item.quantity}
                                            onChange={(e) =>
                                              handleItemFieldChange(msg.id, idx, 'quantity', Math.max(0, parseInt(e.target.value) || 0))
                                            }
                                            className="w-full px-2 py-1 bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded text-center text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:border-sky-500"
                                          />
                                        </div>
                                        <span className="text-[10px] text-gray-500 dark:text-zinc-400">pcs</span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`font-mono font-bold text-xs px-2.5 py-0.5 rounded ${
                                            item.quantity > 0
                                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/40'
                                              : 'bg-gray-100 dark:bg-zinc-900 text-gray-500 dark:text-zinc-500 border border-gray-200 dark:border-zinc-800'
                                          }`}
                                        >
                                          {item.quantity} pcs
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* ── CARD TYPE 5: CHALLAN / INVOICE / ESTIMATE ITEMS TABLE ── */}
                        {activeItems.length > 0 && draft.actionType !== 'INWARD_STOCK' && draft.actionType !== 'CREATE_ITEM' && (
                          <div className="space-y-2.5">
                            {/* Clean Invoice Table Card */}
                            <div className="rounded-xl border border-gray-200 dark:border-zinc-800/80 bg-gray-50 dark:bg-zinc-800/20 overflow-hidden">
                              {/* Table Column Headers */}
                              <div className="flex items-center justify-between text-[11px] font-medium text-gray-500 dark:text-zinc-400 px-3 pt-2.5 pb-2 border-b border-gray-200 dark:border-zinc-800/60">
                                <span>Product</span>
                                <div className="flex items-center gap-4 text-right shrink-0">
                                  <span className="min-w-[80px] text-right">Qty</span>
                                  <span className="min-w-[50px] text-right">Rate</span>
                                </div>
                              </div>

                              {/* Item Rows */}
                              <div className="divide-y divide-gray-200 dark:divide-zinc-800/50 max-h-64 overflow-y-auto pr-0.5">
                                {activeItems.map((item, idx) => (
                                  <div key={idx} className="p-3">
                                    {editing?.isEditing ? (
                                      /* Edit Mode controls */
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          {draft.actionType === 'SALES_ESTIMATE' && (item.is_custom || item.shade_code === 'CUSTOM') ? (
                                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                              <span className="font-mono font-bold text-amber-700 dark:text-amber-400 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900/60 shrink-0">
                                                CUSTOM
                                              </span>
                                              <input
                                                type="text"
                                                value={item.name || ''}
                                                onChange={(e) => handleItemNameChange(msg.id, idx, e.target.value)}
                                                placeholder="e.g. Labour / Transport / Special Item"
                                                className="w-full px-2 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
                                              />
                                            </div>
                                          ) : (
                                            <div className="flex items-center gap-2">
                                              <span className="font-mono font-bold text-blue-700 dark:text-blue-400 text-xs px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60">
                                                {item.shade_code}
                                              </span>
                                              <span className="text-xs font-semibold text-gray-900 dark:text-white">
                                                {item.name || item.item_category}
                                              </span>
                                              {draft.actionType !== 'SALES_ESTIMATE' && item.available_pcs !== undefined && (
                                                <span className="text-[10px] text-gray-500 dark:text-zinc-500">
                                                  (Stock: {item.available_pcs} pcs)
                                                </span>
                                              )}
                                            </div>
                                          )}
                                          {activeItems.length > 1 && (
                                            <button
                                              type="button"
                                              onClick={() => handleRemoveItem(msg.id, idx)}
                                              className="text-gray-400 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                                              title="Remove item"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                                          <div>
                                            <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                              Qty (pcs)
                                            </label>
                                            <input
                                              type="number"
                                              min="1"
                                              max={isOutwardDoc && item.available_pcs !== undefined ? item.available_pcs : undefined}
                                              value={item.quantity}
                                              onChange={(e) => {
                                                const val = parseInt(e.target.value) || 0;
                                                const maxStock = isOutwardDoc && item.available_pcs !== undefined ? item.available_pcs : undefined;
                                                const clamped = maxStock !== undefined && maxStock > 0 ? Math.min(val, maxStock) : val;
                                                handleItemFieldChange(msg.id, idx, 'quantity', Math.max(1, clamped));
                                              }}
                                              className={`w-full px-1.5 py-1 bg-white dark:bg-zinc-950 border rounded text-center text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-none ${
                                                isOutwardDoc && item.available_pcs !== undefined && item.quantity > item.available_pcs
                                                  ? 'border-rose-500 text-rose-600 dark:text-rose-300'
                                                  : 'border-gray-300 dark:border-zinc-700 focus:border-blue-500'
                                              }`}
                                            />
                                            {isOutwardDoc && item.available_pcs !== undefined && (
                                              <span className={`text-[8px] block text-center mt-0.5 font-medium truncate ${
                                                item.quantity > item.available_pcs ? 'text-rose-600 dark:text-rose-400' : 'text-gray-500 dark:text-zinc-500'
                                              }`}>
                                                Max: {item.available_pcs}
                                              </span>
                                            )}
                                          </div>
                                          <div>
                                            <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                              Rate ₹
                                            </label>
                                            <input
                                              type="number"
                                              min="0"
                                              value={item.price_per_unit}
                                              onChange={(e) =>
                                                handleItemFieldChange(msg.id, idx, 'price_per_unit', parseFloat(e.target.value) || 0)
                                              }
                                              className="w-full px-1.5 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-center text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                          </div>
                                          <div>
                                            <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                              GST %
                                            </label>
                                            <select
                                              value={item.gst_rate ?? 18}
                                              onChange={(e) => handleItemGstChange(msg.id, idx, parseInt(e.target.value) || 18)}
                                              className="w-full px-1 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-center text-xs font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                                            >
                                              <option value="0">0%</option>
                                              <option value="5">5%</option>
                                              <option value="12">12%</option>
                                              <option value="18">18%</option>
                                              <option value="28">28%</option>
                                            </select>
                                          </div>
                                          <div>
                                            <label className="text-[8px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider block mb-0.5">
                                              HSN Code
                                            </label>
                                            <input
                                              type="text"
                                              placeholder="Opt"
                                              value={(item.shade_code === 'NA420' && item.hsn_sac === '3918' ? '' : item.hsn_sac) || ''}
                                              onChange={(e) => handleItemHsnChange(msg.id, idx, e.target.value)}
                                              className="w-full px-1.5 py-1 bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-700 rounded text-center text-xs font-mono text-gray-900 dark:text-zinc-300 focus:outline-none focus:border-blue-500"
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    ) : (
                                      /* View Mode - 1:1 match with Image 2 */
                                      <div className="flex items-center justify-between gap-2">
                                        {/* Left: Shade Badge + Category/Name + HSN */}
                                        <div className="flex items-start gap-2.5 min-w-0">
                                          {item.is_custom || item.shade_code === 'CUSTOM' ? (
                                            <span className="font-mono font-bold text-amber-700 dark:text-amber-400 text-xs px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900/60 shrink-0 mt-0.5">
                                              CUSTOM
                                            </span>
                                          ) : (
                                            <span className="font-mono font-bold text-blue-700 dark:text-blue-400 text-xs px-2 py-1 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 shrink-0 mt-0.5">
                                              {item.shade_code}
                                            </span>
                                          )}
                                          <div className="min-w-0">
                                            <p className="font-semibold text-gray-900 dark:text-white text-xs leading-snug">
                                              {item.name || item.item_category || 'Standard'}
                                            </p>
                                            <p className="text-[10px] text-gray-500 dark:text-zinc-400 font-mono mt-0.5">
                                              HSN: {item.hsn_sac && item.hsn_sac.trim() !== '' && !(item.shade_code === 'NA420' && item.hsn_sac === '3918') ? item.hsn_sac : 'N/A'}
                                            </p>
                                          </div>
                                        </div>

                                        {/* Right: Quantity + Available Stock or Rate + Price */}
                                        <div className="flex items-center gap-4 text-right shrink-0">
                                          <div className="min-w-[80px] text-right">
                                            <p className="font-bold text-gray-900 dark:text-white text-xs font-mono">
                                              {item.quantity} {item.unit || 'pcs'}
                                            </p>
                                            {draft.actionType === 'SALES_ESTIMATE' ? (
                                              <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                                                @ ₹{item.price_per_unit || 0}/{item.unit || 'pcs'}
                                              </p>
                                            ) : (
                                              <p className="text-[10px] text-gray-500 dark:text-zinc-500">
                                                (in stock: {item.available_pcs} pcs)
                                              </p>
                                            )}
                                          </div>
                                          <div className="min-w-[50px] text-right">
                                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                                              {item.total_amount > 0 ? `₹${item.total_amount.toLocaleString('en-IN')}` : '₹0'}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>

                              {/* Add Custom Item button in Edit Mode for Sales Estimate */}
                              {editing?.isEditing && draft.actionType === 'SALES_ESTIMATE' && (
                                <div className="p-2 border-t border-gray-200 dark:border-zinc-800/60 bg-gray-100/50 dark:bg-zinc-950/30">
                                  <button
                                    type="button"
                                    onClick={() => handleAddCustomItem(msg.id)}
                                    className="w-full py-1.5 px-3 rounded-lg border border-dashed border-gray-300 dark:border-zinc-700 hover:border-amber-500/70 text-gray-600 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-300 bg-white dark:bg-zinc-900/40 hover:bg-amber-50 dark:hover:bg-amber-950/20 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                                    <span>+ Add Custom Item / Service</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Grand Total Bar - EXACT match with Image 2 */}
                            <div className="rounded-xl bg-gray-100/90 dark:bg-zinc-800/40 border border-gray-200 dark:border-zinc-800/80 px-3.5 py-2.5 flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-gray-900 dark:text-white text-xs">Grand Total</span>
                                <span className="text-[11px] text-gray-500 dark:text-zinc-400 font-normal">
                                  ({activeItems.length} {activeItems.length === 1 ? 'item' : 'items'})
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="h-4 w-px bg-gray-300 dark:bg-zinc-700/60" />
                                <span className="font-mono font-bold text-base text-gray-900 dark:text-white">
                                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                        </fieldset>

                        {/* Peaceful In-card Stock Shortage Warning */}
                        {hasStockError && (
                          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 mt-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                            <span>
                              <strong>Stock kam hai:</strong> '{stockExceededItem?.shade_code}' ({stockExceededItem?.item_category}) ka godown me sirf {stockExceededItem?.available_pcs} pcs available hai.
                            </span>
                          </div>
                        )}

                        {/* In-card Execution Error Banner */}
                        {confirmError?.msgId === msg.id && (
                          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 mt-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                            <span>{confirmError.error}</span>
                          </div>
                        )}

                        {/* ── Action Buttons Bar: Clear Hierarchy ── */}
                        <div className="flex items-center justify-between pt-3 border-t border-gray-200 dark:border-zinc-800/80">
                          {/* Left: Deny (subtle ghost) */}
                          <button
                            type="button"
                            onClick={() => handleDenyAction(msg.id)}
                            disabled={isConfirming}
                            className="text-xs font-medium text-gray-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 py-1.5 px-3 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none disabled:cursor-not-allowed"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Deny</span>
                          </button>

                          {/* Right: Edit & Confirm */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleEdit(msg.id, draft)}
                              disabled={isConfirming}
                              className={`text-xs font-medium py-1.5 px-3 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none disabled:cursor-not-allowed ${
                                editing?.isEditing
                                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                                  : 'bg-white hover:bg-gray-50 text-gray-700 border-gray-300 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-200 dark:border-zinc-700/80'
                              }`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{editing?.isEditing ? 'Done' : 'Edit'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleConfirmAction(msg.id, draft)}
                              disabled={isConfirming || hasStockError}
                              className={`text-xs font-semibold py-1.5 px-4 rounded-lg text-white transition-all flex items-center gap-1.5 shadow-md ${
                                hasStockError
                                  ? 'bg-gray-200 dark:bg-zinc-800 text-gray-400 dark:text-zinc-500 border border-gray-300 dark:border-zinc-700 cursor-not-allowed opacity-50 shadow-none'
                                  : 'bg-emerald-600 hover:bg-emerald-500 active:scale-95 shadow-emerald-950/60 cursor-pointer disabled:opacity-70 disabled:cursor-wait'
                              }`}
                              title={hasStockError ? 'Stock se zyada quantity hone par confirm nahi ho sakta' : 'Confirm and create document'}
                            >
                              {isConfirming ? (
                                <ThinkingOrb state="weaving" size={20} speed={1.5} theme="dark" color="#ffffff" dotSize={2.0} />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-white" />
                              )}
                              <span className="text-white">{isConfirming ? 'Confirming...' : 'Confirm'}</span>
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* ── Auto-Cleanup Success Receipt (Sleek Single-Line Banner) ── */}
                    {receipt && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="w-full max-w-[98%] bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 mt-1 shadow-xs"
                      >
                        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 min-w-0 flex-1">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <p className="font-semibold text-xs text-emerald-900 dark:text-emerald-200 truncate">{receipt.message}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {receipt.viewUrl && (
                            <a
                              href={receipt.viewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-emerald-500 transition-colors shadow-2xs"
                            >
                              <span>View Document</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}

                          {/* Share Button & Popover */}
                          <div className="relative share-menu-container">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenShareMenuMsgId(openShareMenuMsgId === msg.id ? null : msg.id)
                              }
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-emerald-300 dark:border-zinc-700 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] inline-flex items-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                              title="Share Document"
                            >
                              {isSharingDoc && openShareMenuMsgId === msg.id ? (
                                <Loader2 className="w-3 h-3 animate-spin text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Share2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              )}
                              <span>Share</span>
                            </button>

                            <AnimatePresence>
                              {openShareMenuMsgId === msg.id && (
                                <motion.div
                                  initial={{ opacity: 0, y: 6, scale: 0.95 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 6, scale: 0.95 }}
                                  className="absolute right-0 bottom-full mb-2 w-48 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700/90 rounded-2xl shadow-2xl p-1.5 z-50 backdrop-blur-xl"
                                >
                                  <div className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 border-b border-gray-100 dark:border-zinc-800/80 mb-1">
                                    Share Formats
                                  </div>

                                  {/* Share PNG */}
                                  <button
                                    type="button"
                                    disabled={isSharingDoc}
                                    onClick={() => handleShareDocument(receipt, 'png')}
                                    className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-800 dark:text-zinc-200 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                                        <FileImage className="w-3.5 h-3.5" />
                                      </div>
                                      <div>
                                        <p className="font-bold text-[11px] leading-tight">Share PNG</p>
                                        <p className="text-[9px] text-gray-500 dark:text-zinc-400">Image / WhatsApp</p>
                                      </div>
                                    </div>
                                    <span className="text-[9px] font-mono font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">
                                      PNG
                                    </span>
                                  </button>

                                  {/* Share PDF */}
                                  <button
                                    type="button"
                                    disabled={isSharingDoc}
                                    onClick={() => handleShareDocument(receipt, 'pdf')}
                                    className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-800 dark:text-zinc-200 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-50 mt-0.5"
                                  >
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                                        <FileText className="w-3.5 h-3.5" />
                                      </div>
                                      <div>
                                        <p className="font-bold text-[11px] leading-tight">Share PDF</p>
                                        <p className="text-[9px] text-gray-500 dark:text-zinc-400">Official Document</p>
                                      </div>
                                    </div>
                                    <span className="text-[9px] font-mono font-bold bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded">
                                      PDF
                                    </span>
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* Denied badge */}
                    {msg.isDenied && (
                      <div className="text-[10px] text-gray-500 dark:text-zinc-400 font-medium flex items-center gap-1 px-1">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                        <span>Draft was cancelled. No changes were made.</span>
                      </div>
                    )}

                    {/* Expired draft badge (10 min timeout) */}
                    {isDraftExpired && !receipt && !msg.isDenied && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-zinc-900/60 border border-amber-200/80 dark:border-zinc-800 text-xs mt-1 w-full max-w-[98%] shadow-xs">
                        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500/90 shrink-0" />
                        <span className="font-medium text-amber-900 dark:text-zinc-300">
                          Draft expire ho gaya (10 min timeout). Action confirm nahi hua.
                        </span>
                      </div>
                    )}

                    {/* Superseded draft badge (closed because user sent another prompt) */}
                    {isDraftSuperseded && !receipt && !msg.isDenied && !isDraftExpired && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-100 dark:bg-zinc-900/40 border border-gray-200 dark:border-zinc-800/60 text-xs mt-1 w-full max-w-[98%] shadow-xs">
                        <Ban className="w-3.5 h-3.5 text-gray-400 dark:text-zinc-500 shrink-0" />
                        <span className="font-medium text-gray-600 dark:text-zinc-400">
                          Naya prompt aane par yeh draft band kar diya gaya.
                        </span>
                      </div>
                    )}
                  </div>
                );
              });
            })()}

              {/* Live Step Progress Pill */}
              {isProcessing && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900/95 border border-gray-200 dark:border-zinc-800 shadow-sm self-start my-1"
                >
                  <ThinkingOrb
                    state="searching"
                    size={20}
                    speed={1.2}
                    theme={isDark ? 'dark' : 'light'}
                    color={isDark ? '#ffffff' : '#2563eb'}
                    dotSize={2.0}
                  />
                  <span className="text-[11px] font-semibold text-gray-700 dark:text-zinc-300 animate-pulse">
                    {currentStepLabel || 'Thinking...'}
                  </span>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Input Area */}
            <div className="p-3 bg-white dark:bg-[#0c1017] border-t border-gray-200 dark:border-zinc-800 shrink-0 space-y-2">
              {/* Mic Permission Helper Banner */}
              {micPermissionDenied && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2 shadow-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-amber-950 dark:text-amber-100">Chrome Me Pehle Se 'Block' Saved Hai</p>
                      <p className="text-[10px] text-amber-800 dark:text-amber-300 leading-normal">
                        Chrome ka popup wapas laane ke liye: URL bar me <span className="font-mono font-bold">localhost:3000</span> ke left me <strong>Settings / Lock icon (🎛️ / 🔒)</strong> dabayein aur <strong>Reset permission</strong> ya Microphone ko <strong>ON</strong> karein.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMicPermissionDenied(false)}
                    className="text-amber-500 hover:text-amber-700 dark:hover:text-amber-300 p-0.5 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}

              {/* Input & Mic Bar */}
              <div className="relative flex items-center gap-2">
                {/* Voice Mic Button */}
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={isTranscribing}
                  className={`p-2.5 rounded-2xl transition-all cursor-pointer flex items-center justify-center shrink-0 z-30 ${
                    isTranscribing
                      ? 'bg-gray-400 text-white cursor-not-allowed opacity-60'
                      : isListening
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/40 ring-2 ring-cyan-400'
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                  }`}
                  title={isListening ? 'Bolna band karein (Click to stop)' : 'Bol kar likhein (Click to speak in Hindi/English)'}
                >
                  {isListening ? <MicOff className="w-4 h-4 animate-pulse" /> : <Mic className="w-4 h-4" />}
                </button>

                {/* Text input area with Smooth Soundwave Animation Overlay */}
                <div className="relative flex-1 flex items-center min-w-0 overflow-hidden rounded-2xl">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Bol kar ya type karke batayein..."
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl text-xs font-medium text-gray-900 dark:text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-600"
                  />

                  {/* Soundwave Line Animation Overlay (Blue & Black theme, smooth slide up from bottom, slide down to bottom) */}
                  <AnimatePresence>
                    {(isListening || isTranscribing) && (
                      <motion.div
                        initial={{ opacity: 0, y: 35 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 35 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 z-20 flex items-center justify-between px-3.5 bg-black dark:bg-[#07090e] border border-blue-500/60 shadow-lg shadow-blue-950/60 backdrop-blur-xl rounded-2xl overflow-hidden select-none"
                      >
                        {/* Glowing Status Indicator */}
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="relative flex h-2 w-2 shrink-0">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                          </span>
                          <span className="text-[11px] font-semibold text-blue-100 tracking-wide truncate">
                            {isTranscribing ? 'Processing voice...' : 'Listening...'}
                          </span>
                        </div>

                        {/* Animated Soundwave Equalizer Lines (Electric Blue & Cyan Glowing Lines) */}
                        <div className="flex items-center gap-1.5 h-6 shrink-0 pl-2">
                          {[0.1, 0.4, 0.7, 0.2, 0.9, 0.5, 0.8, 0.3, 0.6, 1.0].map((delay, idx) => (
                            <motion.span
                              key={idx}
                              animate={{
                                height: ['4px', '20px', '7px', '18px', '4px'],
                              }}
                              transition={{
                                duration: 0.9,
                                repeat: Infinity,
                                ease: 'easeInOut',
                                delay: delay * 0.12,
                              }}
                              className="w-1 rounded-full bg-gradient-to-t from-blue-600 via-cyan-400 to-blue-300 shadow-[0_0_8px_rgba(56,189,248,0.8)]"
                            />
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Send Button */}
                <button
                  type="button"
                  disabled={!inputText.trim() || isProcessing}
                  onClick={() => handleSendMessage()}
                  className="p-2.5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-30 transition-opacity cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden Portal for Clean Unclipped A4 Rendering for Share PNG */}
      {hiddenShareData && (
        <div
          style={{
            position: 'fixed',
            top: -99999,
            left: -99999,
            width: '794px',
            opacity: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <div ref={hiddenShareRenderRef}>
            {hiddenShareData.type === 'challan' && <ChallanPreview data={hiddenShareData.data} />}
            {hiddenShareData.type === 'invoice' && <InvoicePreview data={hiddenShareData.data} />}
            {hiddenShareData.type === 'estimate' && <EstimatePreview data={hiddenShareData.data} />}
          </div>
        </div>
      )}
    </>
  );
}
