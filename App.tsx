
import React, { useState, useRef, useEffect } from 'react';
import { Meeting, MeetingSummary, AppState, TranscriptSegment, SpeakerInfo } from './types';
import { processMeetingAudio } from './services/geminiService';
import AudioVisualizer from './components/AudioVisualizer';

// Lucide Icons (as SVG components)
const MicIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
);
const StopIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/></svg>
);
const UploadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
);
const UserIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
);
const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
);

const App: React.FC = () => {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentState, setCurrentState] = useState<AppState>(AppState.IDLE);
  const [currentMeeting, setCurrentMeeting] = useState<Meeting | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [processingStatus, setProcessingStatus] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('steno_meetings');
    if (saved) {
      try {
        setMeetings(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved meetings", e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('steno_meetings', JSON.stringify(meetings));
  }, [meetings]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await handleAudioProcessing(audioBlob);
      };

      mediaRecorder.start();
      setCurrentState(AppState.RECORDING);
      setRecordingTime(0);
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access is required to record meetings.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      await handleAudioProcessing(file);
    }
  };

  const handleAudioProcessing = async (audioBlob: Blob) => {
    setCurrentState(AppState.PROCESSING);
    setProcessingStatus("Reading audio data...");

    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const base64data = (reader.result as string).split(',')[1];
      try {
        setProcessingStatus("Identifying speakers & summarizing...");
        const result = await processMeetingAudio(base64data, audioBlob.type);
        
        const newMeeting: Meeting = {
          id: Date.now().toString(),
          title: `Meeting - ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          date: Date.now(),
          duration: recordingTime,
          transcript: result.transcript,
          summary: result.summary,
        };

        setMeetings(prev => [newMeeting, ...prev]);
        setCurrentMeeting(newMeeting);
        setCurrentState(AppState.VIEWING);
      } catch (error) {
        console.error("AI Processing failed:", error);
        alert("Failed to process audio. Please check your API key and connection.");
        setCurrentState(AppState.IDLE);
      }
    };
  };

  const deleteMeeting = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this meeting record?")) {
      setMeetings(prev => prev.filter(m => m.id !== id));
      if (currentMeeting?.id === id) {
        setCurrentMeeting(null);
        setCurrentState(AppState.IDLE);
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Helper to get consistent colors for speakers
  const getSpeakerColor = (name: string) => {
    const colors = [
      'bg-indigo-100 text-indigo-700',
      'bg-emerald-100 text-emerald-700',
      'bg-amber-100 text-amber-700',
      'bg-rose-100 text-rose-700',
      'bg-violet-100 text-violet-700',
      'bg-cyan-100 text-cyan-700'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar: History */}
      <aside className="w-full md:w-80 bg-white border-r border-slate-200 flex flex-col h-[40vh] md:h-screen sticky top-0">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h1 className="text-xl font-bold text-indigo-600 flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">S</div>
            StenoCloud
          </h1>
          <button 
            onClick={() => { setCurrentState(AppState.IDLE); setCurrentMeeting(null); }}
            className="p-2 hover:bg-slate-50 rounded-full transition-colors"
          >
            <MicIcon />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 mb-2">History</div>
          {meetings.length === 0 ? (
            <div className="text-sm text-slate-400 text-center py-8 italic">No meetings recorded yet.</div>
          ) : (
            meetings.map(m => (
              <div 
                key={m.id}
                onClick={() => { setCurrentMeeting(m); setCurrentState(AppState.VIEWING); }}
                className={`group p-4 rounded-xl cursor-pointer border transition-all ${currentMeeting?.id === m.id ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-slate-100 hover:border-indigo-100 hover:bg-slate-50'}`}
              >
                <div className="flex justify-between items-start mb-1">
                  <h3 className="font-medium text-sm truncate w-4/5">{m.title}</h3>
                  <button onClick={(e) => deleteMeeting(m.id, e)} className="opacity-0 group-hover:opacity-100 transition-opacity p-1">
                    <TrashIcon />
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>{new Date(m.date).toLocaleDateString()}</span>
                  <span>•</span>
                  <span>{formatTime(m.duration || 0)}</span>
                </div>
              </div>
            ))
          )}
        </div>
        
        <div className="p-4 bg-slate-50 border-t border-slate-200">
          <p className="text-[10px] text-slate-400 text-center uppercase tracking-widest font-bold">Powered by Gemini 3 Flash</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto h-screen bg-slate-50">
        <div className="max-w-4xl mx-auto p-4 md:p-10">
          
          {currentState === AppState.IDLE && (
            <div className="flex flex-col items-center justify-center min-h-[70vh] text-center space-y-8 animate-in fade-in duration-700">
              <div className="space-y-4">
                <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <MicIcon />
                </div>
                <h2 className="text-3xl font-bold tracking-tight">Capture your next big idea</h2>
                <p className="text-slate-500 max-w-md mx-auto">Record your meeting or upload an audio file. We'll handle the transcription, identify speakers, and provide an intelligent summary.</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 w-full max-w-xs sm:max-w-none justify-center">
                <button 
                  onClick={startRecording}
                  className="px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-semibold shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <MicIcon /> Start Recording
                </button>
                <label className="px-8 py-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-2xl font-semibold cursor-pointer flex items-center justify-center gap-2 transition-all">
                  <UploadIcon /> Upload File
                  <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          )}

          {currentState === AppState.RECORDING && (
            <div className="flex flex-col items-center justify-center min-h-[70vh] text-center space-y-8">
              <div className="relative">
                <div className="w-32 h-32 bg-red-50 text-red-500 rounded-full flex items-center justify-center animate-pulse">
                  <MicIcon />
                </div>
                <div className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold px-2 py-1 rounded-full">REC</div>
              </div>
              
              <div className="space-y-2">
                <h2 className="text-4xl font-mono font-bold text-slate-800">{formatTime(recordingTime)}</h2>
                <p className="text-slate-400 font-medium">Listening to your meeting...</p>
              </div>

              <div className="w-full max-w-lg">
                <AudioVisualizer stream={streamRef.current} isRecording={true} />
              </div>

              <button 
                onClick={stopRecording}
                className="px-12 py-5 bg-slate-900 hover:bg-black text-white rounded-2xl font-bold flex items-center gap-3 transition-all active:scale-95 shadow-xl"
              >
                <StopIcon /> Stop & Process
              </button>
            </div>
          )}

          {currentState === AppState.PROCESSING && (
            <div className="flex flex-col items-center justify-center min-h-[70vh] text-center space-y-8">
              <div className="w-20 h-20 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-slate-800">Processing Audio</h2>
                <p className="text-slate-500 italic">"{processingStatus}"</p>
              </div>
            </div>
          )}

          {currentState === AppState.VIEWING && currentMeeting && (
            <div className="animate-in slide-in-from-bottom-4 duration-500 pb-20">
              <header className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <div className="text-indigo-600 text-sm font-bold uppercase tracking-widest mb-2">Meeting Intelligence</div>
                  <h1 className="text-4xl font-black tracking-tight text-slate-900 mb-2">{currentMeeting.title}</h1>
                  <div className="flex items-center gap-4 text-slate-500">
                    <span className="flex items-center gap-1 font-medium">{new Date(currentMeeting.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
                    <span>•</span>
                    <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded text-xs font-bold">{formatTime(currentMeeting.duration)} Duration</span>
                  </div>
                </div>
                <div className="flex gap-2">
                    <span className="px-3 py-1 bg-green-50 text-green-700 border border-green-100 rounded-full text-xs font-semibold flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                        Tone: {currentMeeting.summary.sentiment}
                    </span>
                </div>
              </header>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Content Column */}
                <div className="lg:col-span-2 space-y-8">
                  {/* Overview Card */}
                  <section className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                      Overview
                    </h2>
                    <p className="text-slate-600 leading-relaxed text-lg">
                      {currentMeeting.summary.overview}
                    </p>
                  </section>

                  {/* Speakers Card */}
                  <section className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                    <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                      <UserIcon /> Participants
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {currentMeeting.summary.speakers.map((speaker, i) => (
                        <div key={i} className="p-4 rounded-2xl border border-slate-50 bg-slate-50/50">
                          <div className={`inline-block px-2 py-1 rounded-lg text-xs font-bold mb-2 ${getSpeakerColor(speaker.name)}`}>
                            {speaker.name}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {speaker.contribution}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Key Points & Action Items */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <section className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100">
                      <h2 className="text-lg font-bold text-indigo-900 mb-4">Key Takeaways</h2>
                      <ul className="space-y-3">
                        {currentMeeting.summary.keyPoints.map((point, i) => (
                          <li key={i} className="flex gap-3 text-sm text-indigo-800 leading-snug">
                            <span className="text-indigo-400 mt-1">•</span>
                            {point}
                          </li>
                        ))}
                      </ul>
                    </section>

                    <section className="bg-amber-50 p-8 rounded-3xl border border-amber-100">
                      <h2 className="text-lg font-bold text-amber-900 mb-4">Action Items</h2>
                      <ul className="space-y-3">
                        {currentMeeting.summary.actionItems.map((item, i) => (
                          <li key={i} className="flex gap-3 text-sm text-amber-800 leading-snug">
                            <div className="w-5 h-5 rounded-md border-2 border-amber-200 mt-0.5 flex-shrink-0"></div>
                            {item}
                          </li>
                        ))}
                        {currentMeeting.summary.actionItems.length === 0 && (
                            <li className="text-xs text-amber-600 italic">No action items identified.</li>
                        )}
                      </ul>
                    </section>
                  </div>
                  
                  {/* Structured Transcript Card */}
                  <section className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                    <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                      Meeting Transcript
                    </h2>
                    <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                      {currentMeeting.transcript.map((segment, i) => (
                        <div key={i} className="flex flex-col space-y-1">
                          <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md self-start ${getSpeakerColor(segment.speaker)}`}>
                            {segment.speaker}
                          </span>
                          <p className="text-sm text-slate-700 leading-relaxed pl-1">
                            {segment.text}
                          </p>
                        </div>
                      ))}
                      {currentMeeting.transcript.length === 0 && (
                        <div className="text-sm text-slate-400 italic py-10 text-center bg-slate-50 rounded-2xl">
                          Transcript processing failed or audio was too short.
                        </div>
                      )}
                    </div>
                  </section>
                </div>

                {/* Right Column / Quick Info */}
                <aside className="space-y-6">
                    <div className="bg-slate-900 text-white p-8 rounded-3xl shadow-lg">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-indigo-400 mb-4">Quick Insights</h3>
                        <div className="space-y-4">
                            <div>
                                <div className="text-xs text-slate-400 mb-1">Speaker Count</div>
                                <div className="text-xl font-bold text-white">
                                  {currentMeeting.summary.speakers.length} Participants
                                </div>
                            </div>
                            <div>
                                <div className="text-xs text-slate-400 mb-1">Topic Coverage</div>
                                <div className="flex flex-wrap gap-2 mt-2">
                                    {currentMeeting.summary.keyPoints.slice(0, 3).map((point, i) => (
                                      <span key={i} className="px-2 py-1 bg-slate-800 text-[10px] rounded border border-slate-700 truncate max-w-full">
                                        {point.split(' ').slice(0, 3).join(' ')}...
                                      </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-3xl border border-slate-100">
                        <button 
                            onClick={() => window.print()}
                            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors mb-2"
                        >
                            Export PDF
                        </button>
                        <button 
                            onClick={() => {
                                const textTranscript = currentMeeting.transcript.map(s => `${s.speaker}: ${s.text}`).join('\n\n');
                                const blob = new Blob([textTranscript], { type: 'text/plain' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `${currentMeeting.title}-transcript.txt`;
                                a.click();
                            }}
                            className="w-full py-3 bg-white hover:bg-slate-50 text-slate-500 text-sm font-medium rounded-xl transition-colors"
                        >
                            Download TXT
                        </button>
                    </div>
                </aside>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
};

export default App;
