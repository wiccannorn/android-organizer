
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DesktopApp, Drawer, ModalType, AppState } from './types';
import { INITIAL_APPS, INITIAL_DRAWERS, ICONS, DRAWER_COLORS } from './constants';
import { editImageWithAI, complexQueryAI } from './services/gemini';

// --- Sub-components ---

interface ModalProps {
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: string;
}

const Modal: React.FC<ModalProps> = ({ onClose, title, children, width = 'max-w-md' }) => (
  <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
    <div className={`glass w-full ${width} rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 border border-white/40`}>
      <div className="frosted-texture"></div>
      <div className="px-8 py-5 flex justify-between items-center bg-white/10 border-b border-white/20">
        <h3 className="text-white font-bold text-lg tracking-tight drop-shadow-sm">{title}</h3>
        <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center bg-white/10 text-white/60 hover:text-white hover:bg-red-500/60 transition-all border border-white/10">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <div className="p-8 relative z-10 max-h-[80vh] overflow-y-auto custom-scrollbar">
        {children}
      </div>
    </div>
  </div>
);

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('glassbox_state');
    if (saved) return JSON.parse(saved);
    return {
      apps: INITIAL_APPS,
      drawers: INITIAL_DRAWERS,
      boxBackgroundImage: null,
    };
  });

  const [activeModal, setActiveModal] = useState<ModalType>(ModalType.NONE);
  const [isEditingApps, setIsEditingApps] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [time, setTime] = useState(new Date());
  
  // Form states
  const [newAppName, setNewAppName] = useState('');
  const [newAppUrl, setNewAppUrl] = useState('');
  const [newAppIcon, setNewAppIcon] = useState('');
  const [newAppDrawer, setNewAppDrawer] = useState('');
  const [newDrawerName, setNewDrawerName] = useState('');
  const [selectedDrawerColor, setSelectedDrawerColor] = useState('');
  const [editingDrawerId, setEditingDrawerId] = useState<string | null>(null);

  // Thinking Mode states
  const [thinkPrompt, setThinkPrompt] = useState('');
  const [thinkResponse, setThinkResponse] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  // Live Clock Update
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Persist state
  useEffect(() => {
    localStorage.setItem('glassbox_state', JSON.stringify(state));
  }, [state]);

  const toggleDrawer = (drawerId: string) => {
    setState(prev => ({
      ...prev,
      drawers: prev.drawers.map(d => d.id === drawerId ? { ...d, isOpen: !d.isOpen } : d)
    }));
  };

  const deleteApp = (appId: string) => {
    setState(prev => ({
      ...prev,
      apps: prev.apps.filter(a => a.id !== appId)
    }));
  };

  const deleteDrawer = (drawerId: string) => {
    setState(prev => ({
      ...prev,
      drawers: prev.drawers.filter(d => d.id !== drawerId),
      apps: prev.apps.map(a => a.drawerId === drawerId ? { ...a, drawerId: 'unassigned' } : a)
    }));
  };

  const handleAddApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName || !newAppUrl) return;
    const newApp: DesktopApp = {
      id: Date.now().toString(),
      name: newAppName,
      url: newAppUrl,
      icon: newAppIcon || `https://www.google.com/s2/favicons?domain=${newAppUrl}&sz=128`,
      drawerId: newAppDrawer || (state.drawers[0]?.id || 'work')
    };
    setState(prev => ({ ...prev, apps: [...prev.apps, newApp] }));
    setActiveModal(ModalType.NONE);
    setNewAppName('');
    setNewAppUrl('');
    setNewAppIcon('');
  };

  const handleAddDrawer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDrawerName) return;
    const newDrawer: Drawer = {
      id: Date.now().toString(),
      name: newDrawerName,
      isOpen: true,
      color: selectedDrawerColor
    };
    setState(prev => ({ ...prev, drawers: [...prev.drawers, newDrawer] }));
    setActiveModal(ModalType.NONE);
    setNewDrawerName('');
    setSelectedDrawerColor('');
  };

  const handleUpdateDrawer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDrawerId || !newDrawerName) return;
    setState(prev => ({
      ...prev,
      drawers: prev.drawers.map(d => d.id === editingDrawerId ? { ...d, name: newDrawerName, color: selectedDrawerColor } : d)
    }));
    setActiveModal(ModalType.NONE);
    setEditingDrawerId(null);
    setNewDrawerName('');
    setSelectedDrawerColor('');
  };

  const openEditDrawer = (drawer: Drawer) => {
    setEditingDrawerId(drawer.id);
    setNewDrawerName(drawer.name);
    setSelectedDrawerColor(drawer.color || '');
    setActiveModal(ModalType.EDIT_DRAWER);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setState(prev => ({ ...prev, boxBackgroundImage: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAiEdit = async () => {
    if (!state.boxBackgroundImage || !aiPrompt) return;
    setIsProcessingAI(true);
    try {
      const newImage = await editImageWithAI(state.boxBackgroundImage, aiPrompt);
      setState(prev => ({ ...prev, boxBackgroundImage: newImage }));
      setAiPrompt('');
      setActiveModal(ModalType.NONE);
    } catch (err) {
      alert("AI failed to process. Check API connection.");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleThinkAI = async () => {
    if (!thinkPrompt) return;
    setIsThinking(true);
    setThinkResponse('');
    try {
      const result = await complexQueryAI(thinkPrompt);
      setThinkResponse(result);
    } catch (err) {
      setThinkResponse("Thinking engine failed to start. Verify your connection.");
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center p-6 md:p-10 overflow-hidden select-none">
      
      {/* Background Decor */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[10%] left-[20%] w-[40%] h-[40%] bg-sky-400/20 rounded-full blur-[120px] animate-pulse-slow"></div>
        <div className="absolute bottom-[20%] right-[10%] w-[50%] h-[50%] bg-blue-600/10 rounded-full blur-[150px] animate-pulse-slow"></div>
      </div>

      {/* Main GlassBox Container */}
      <div 
        className="relative glass w-full max-w-6xl h-[85vh] rounded-[3rem] overflow-hidden flex flex-col transition-all duration-1000 ease-out z-10"
        style={{
          backgroundImage: state.boxBackgroundImage ? `url(${state.boxBackgroundImage})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Surface Visual Layers */}
        <div className="aero-shine"></div>
        <div className="frosted-texture"></div>
        <div className="absolute inset-0 bg-white/5 pointer-events-none"></div>

        {/* Windows Aero Style Title Bar */}
        <div className="relative z-20 w-full px-10 py-6 flex items-center justify-between glass-dark">
          <div className="flex items-center gap-6">
            <div className="flex flex-col">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-white/30 to-white/10 flex items-center justify-center shadow-xl border border-white/30">
                  <span className="text-xl drop-shadow-lg">🪟</span>
                </div>
                <h1 className="text-2xl font-bold text-white tracking-tight drop-shadow-md">
                  <span className="opacity-80 font-light">Glass</span>Box
                </h1>
              </div>
            </div>

            <div className="h-8 w-px bg-white/20 mx-2 hidden md:block"></div>

            {/* Live Clock */}
            <div className="hidden md:flex flex-col">
              <span className="text-lg font-semibold text-white/90 tabular-nums drop-shadow-sm">
                {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest">
                SYSTEM OPERATIONAL
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => setActiveModal(ModalType.THINK_AI)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/40 text-white text-xs font-bold transition-all border border-indigo-400/30 shadow-sm"
              title="Enter Thinking Mode"
            >
              <ICONS.Brain />
              <span>THINK MODE</span>
            </button>

            <button 
              onClick={() => setActiveModal(ModalType.EDIT_IMAGE)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 hover:border-white/40 shadow-sm"
            >
              <ICONS.Sparkles />
              <span>AI SCULPT</span>
            </button>

            <div className="flex items-center bg-white/10 p-1.5 rounded-full border border-white/10 shadow-inner">
              <button 
                onClick={() => setIsEditingApps(!isEditingApps)}
                className={`p-2.5 rounded-full transition-all ${isEditingApps ? 'bg-red-500/80 text-white shadow-lg' : 'text-white/60 hover:text-white hover:bg-white/10'}`}
                title="Edit Apps"
              >
                <ICONS.Edit />
              </button>
              <button 
                onClick={() => setActiveModal(ModalType.ADD_APP)}
                className="p-2.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-all"
                title="Add App"
              >
                <ICONS.Plus />
              </button>
              <label className="p-2.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-all cursor-pointer" title="Background">
                <ICONS.Image />
                <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
              </label>
            </div>

            {/* Aero-ish Window Controls */}
            <div className="flex items-center gap-2.5 ml-4 px-3 py-2 rounded-full bg-black/10 border border-white/5">
              <div className="w-3.5 h-3.5 rounded-full bg-white/10 border border-white/20 hover:bg-amber-400 transition-colors cursor-pointer"></div>
              <div className="w-3.5 h-3.5 rounded-full bg-white/10 border border-white/20 hover:bg-emerald-400 transition-colors cursor-pointer"></div>
              <div className="w-3.5 h-3.5 rounded-full bg-white/10 border border-white/20 hover:bg-rose-500 transition-colors cursor-pointer"></div>
            </div>
          </div>
        </div>

        {/* Modular Viewport */}
        <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar p-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 items-start content-start">
          {state.drawers.map(drawer => (
            <div key={drawer.id} className="flex flex-col gap-4">
              {/* Drawer Header */}
              <div 
                className={`flex items-center justify-between px-6 py-4 rounded-3xl transition-all border ${drawer.isOpen ? 'bg-white/10 shadow-lg' : 'bg-white/5 hover:bg-white/10'}`}
                style={{
                  borderColor: drawer.color ? `${drawer.color}80` : 'rgba(255,255,255,0.25)',
                  backgroundColor: drawer.color ? `${drawer.color}20` : undefined,
                  boxShadow: drawer.isOpen && drawer.color ? `0 10px 30px -5px ${drawer.color}30` : undefined
                }}
                onClick={() => toggleDrawer(drawer.id)}
              >
                <div className="flex items-center gap-4 cursor-pointer">
                   <div className={`transition-transform duration-300 text-white/50 ${drawer.isOpen ? 'rotate-180' : ''}`}>
                     <ICONS.ChevronDown />
                   </div>
                   <h2 className="text-white font-bold text-xs tracking-[0.15em] uppercase drop-shadow-sm">{drawer.name}</h2>
                </div>
                <div className="flex items-center gap-2">
                  {isEditingApps && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); openEditDrawer(drawer); }} 
                      className="text-white/20 hover:text-white transition-colors p-1"
                      title="Drawer Settings"
                    >
                      <ICONS.Settings />
                    </button>
                  )}
                  {isEditingApps && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); deleteDrawer(drawer.id); }} 
                      className="text-white/20 hover:text-rose-400 transition-colors p-1"
                      title="Delete Drawer"
                    >
                      <ICONS.Trash />
                    </button>
                  )}
                </div>
              </div>

              {/* Grid Content */}
              {drawer.isOpen && (
                <div className="grid grid-cols-3 gap-4 p-5 rounded-[2.5rem] drawer-inner animate-in slide-in-from-top-4 duration-500">
                  {state.apps.filter(a => a.drawerId === drawer.id).map(app => (
                    <div key={app.id} className="relative group/app">
                      <a 
                        href={app.url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex flex-col items-center gap-3 p-4 rounded-3xl hover:bg-white/10 transition-all transform hover:-translate-y-1 active:scale-95 border border-transparent hover:border-white/15"
                      >
                        <div className="w-16 h-16 bg-white/10 rounded-[1.5rem] border border-white/30 flex items-center justify-center p-3 shadow-xl overflow-hidden glass hover:border-white/50 transition-colors">
                          <img src={app.icon} alt={app.name} className="w-full h-full object-contain filter drop-shadow-lg" />
                        </div>
                        <span className="text-[10px] text-white/60 font-bold text-center truncate w-full px-1 uppercase tracking-widest">{app.name}</span>
                      </a>
                      {isEditingApps && (
                        <button 
                          onClick={() => deleteApp(app.id)}
                          className="absolute -top-1 -right-1 bg-rose-600 text-white w-6 h-6 flex items-center justify-center rounded-full shadow-xl hover:bg-rose-500 transition-colors z-30"
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                      )}
                    </div>
                  ))}
                  
                  {/* Register App Shortcut */}
                  <button 
                    onClick={() => {
                      setNewAppDrawer(drawer.id);
                      setActiveModal(ModalType.ADD_APP);
                    }}
                    className="flex flex-col items-center justify-center gap-3 p-4 rounded-3xl border border-dashed border-white/20 hover:border-white/40 hover:bg-white/5 transition-all group/addbtn"
                  >
                    <div className="w-16 h-16 flex items-center justify-center rounded-[1.5rem] bg-white/5 border border-white/10 text-white/20 group-hover/addbtn:text-white/50 group-hover/addbtn:border-white/30 transition-all">
                      <ICONS.Plus />
                    </div>
                    <span className="text-[9px] text-white/30 font-bold uppercase tracking-widest">ADD</span>
                  </button>
                </div>
              )}
            </div>
          ))}

          {/* Module Spawner */}
          <button 
            onClick={() => setActiveModal(ModalType.ADD_DRAWER)}
            className="flex flex-col gap-3 group items-center justify-center h-16 rounded-[2rem] border-2 border-dashed border-white/10 hover:border-white/25 hover:bg-white/5 transition-all text-white/20 hover:text-white/60"
          >
            <div className="flex items-center gap-3">
              <ICONS.Plus />
              <span className="text-[10px] font-bold tracking-[0.25em] uppercase">NEW DRAWER</span>
            </div>
          </button>
        </div>

        {/* Status Area */}
        <div className="relative z-20 px-10 py-5 glass-dark border-t border-white/20 flex justify-between items-center text-[10px] text-white/40 font-bold uppercase tracking-[0.2em]">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.5)]"></span>
              AERO ENGINE: ON
            </span>
            {isThinking && (
              <span className="flex items-center gap-2 animate-pulse text-indigo-400">
                <span className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.5)]"></span>
                DEEP THINKING ACTIVE...
              </span>
            )}
          </div>
          <div className="flex gap-8">
            <span className="text-white/20">REGISTRY: {state.apps.length}</span>
            <span className="text-white/20">STATE: SAVED</span>
          </div>
        </div>
      </div>

      {/* Modals */}
      {activeModal === ModalType.ADD_APP && (
        <Modal title="Register Application" onClose={() => setActiveModal(ModalType.NONE)}>
          <form onSubmit={handleAddApp} className="space-y-6">
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-white/30 uppercase tracking-widest mb-2">Display Name</label>
                <input 
                  type="text" 
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-white/40 transition-all font-medium"
                  placeholder="App Name"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-white/30 uppercase tracking-widest mb-2">Target URL</label>
                <input 
                  type="url" 
                  value={newAppUrl}
                  onChange={(e) => setNewAppUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-white/40 transition-all font-medium"
                  placeholder="https://..."
                  required
                />
              </div>
            </div>
            <button 
              type="submit" 
              className="w-full bg-white text-black font-bold py-5 rounded-2xl hover:bg-white/90 transition-all uppercase tracking-widest text-xs"
            >
              DEPLOY APP
            </button>
          </form>
        </Modal>
      )}

      {(activeModal === ModalType.ADD_DRAWER || activeModal === ModalType.EDIT_DRAWER) && (
        <Modal title={activeModal === ModalType.ADD_DRAWER ? "Create Modular Drawer" : "Drawer Personalization"} onClose={() => setActiveModal(ModalType.NONE)}>
          <form onSubmit={activeModal === ModalType.ADD_DRAWER ? handleAddDrawer : handleUpdateDrawer} className="space-y-6">
            <div>
              <label className="block text-[10px] font-black text-white/30 uppercase tracking-widest mb-2">Drawer Label</label>
              <input 
                type="text" 
                value={newDrawerName}
                onChange={(e) => setNewDrawerName(e.target.value)}
                className="w-full bg-white/5 border border-white/20 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-white/40 transition-all font-medium"
                placeholder="e.g. Creative Suite"
                required
              />
            </div>
            
            <div>
              <label className="block text-[10px] font-black text-white/30 uppercase tracking-widest mb-3">Accent Theme</label>
              <div className="grid grid-cols-4 gap-3">
                {DRAWER_COLORS.map(color => (
                  <button
                    key={color.name}
                    type="button"
                    onClick={() => setSelectedDrawerColor(color.value)}
                    className={`h-10 rounded-xl border-2 transition-all flex items-center justify-center group ${selectedDrawerColor === color.value ? 'border-white scale-110 shadow-lg' : 'border-white/10 hover:border-white/40'}`}
                    style={{ backgroundColor: color.value || 'rgba(255,255,255,0.05)' }}
                  >
                    {!color.value && <span className="text-[8px] text-white/20 font-bold">NONE</span>}
                    {selectedDrawerColor === color.value && <div className="w-1.5 h-1.5 rounded-full bg-white"></div>}
                  </button>
                ))}
              </div>
            </div>

            <button 
              type="submit" 
              className="w-full bg-sky-500 text-white font-bold py-5 rounded-2xl hover:bg-sky-400 transition-all uppercase tracking-widest text-xs shadow-lg shadow-sky-500/20"
            >
              {activeModal === ModalType.ADD_DRAWER ? 'INITIALIZE MODULE' : 'SAVE CHANGES'}
            </button>
          </form>
        </Modal>
      )}

      {activeModal === ModalType.EDIT_IMAGE && (
        <Modal title="AI Visual Sculptor" onClose={() => setActiveModal(ModalType.NONE)}>
          <div className="space-y-6">
            <div className="p-5 bg-white/5 border border-white/10 rounded-2xl">
              <p className="text-white/60 text-[11px] leading-relaxed">
                Describe the visual evolution you want for your GlassBox environment. Gemini AI will render a new texture background.
              </p>
            </div>
            
            {state.boxBackgroundImage ? (
              <>
                <div className="relative aspect-video rounded-[2rem] overflow-hidden border border-white/20 bg-black/40 shadow-inner">
                  <img src={state.boxBackgroundImage} className="w-full h-full object-cover opacity-80" alt="Preview" />
                  {isProcessingAI && (
                    <div className="absolute inset-0 bg-black/70 backdrop-blur-md flex flex-col items-center justify-center gap-5">
                      <div className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full animate-spin" />
                      <p className="text-white text-[10px] font-black tracking-widest uppercase">Processing...</p>
                    </div>
                  )}
                </div>
                
                <div>
                  <textarea 
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full bg-white/5 border border-white/20 rounded-2xl px-5 py-4 text-white placeholder:text-white/20 focus:outline-none focus:border-white/40 transition-all min-h-[120px] resize-none text-sm leading-relaxed"
                    placeholder="Describe changes (e.g. Make it more vibrant, add glowing neon edges...)"
                    disabled={isProcessingAI}
                  />
                </div>

                <button 
                  onClick={handleAiEdit}
                  disabled={!aiPrompt || isProcessingAI}
                  className="w-full bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold py-5 rounded-2xl hover:opacity-90 transition-all flex items-center justify-center gap-3 disabled:opacity-30 uppercase tracking-widest text-xs shadow-xl"
                >
                  <ICONS.Sparkles />
                  ENGAGE TRANSFORMATION
                </button>
              </>
            ) : (
              <div className="text-center py-10 border-2 border-dashed border-white/10 rounded-[2rem] bg-black/20">
                <p className="text-white/20 text-[10px] font-black uppercase tracking-widest mb-4">Base image required</p>
                <label className="px-6 py-3 rounded-2xl bg-white/10 text-white/60 text-[10px] font-black tracking-widest uppercase cursor-pointer hover:bg-white/20 transition-all border border-white/20">
                  UPLOAD BASE
                  <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                </label>
              </div>
            )}
          </div>
        </Modal>
      )}

      {activeModal === ModalType.THINK_AI && (
        <Modal 
          title="Aero Thinking Engine" 
          onClose={() => setActiveModal(ModalType.NONE)}
          width="max-w-3xl"
        >
          <div className="space-y-6">
            <div className="p-6 bg-indigo-500/10 border border-indigo-500/20 rounded-3xl relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent pointer-events-none"></div>
              <p className="text-indigo-200/80 text-sm leading-relaxed relative z-10">
                Deploying <strong>Gemini 3 Pro</strong> with a full 32K thinking budget. Ask your most complex technical, organizational, or creative queries.
              </p>
            </div>
            
            <div className="space-y-4">
              <div className="relative">
                <textarea 
                  value={thinkPrompt}
                  onChange={(e) => setThinkPrompt(e.target.value)}
                  className="w-full bg-black/30 border border-white/20 rounded-[2rem] px-8 py-6 text-white placeholder:text-white/20 focus:outline-none focus:border-indigo-500/50 transition-all min-h-[150px] resize-none text-base leading-relaxed custom-scrollbar shadow-inner"
                  placeholder="Ask anything complex... (e.g. Design a complete folder structure for a multi-layered production suite or debug a complex system design)"
                  disabled={isThinking}
                />
                <button 
                  onClick={handleThinkAI}
                  disabled={!thinkPrompt || isThinking}
                  className="absolute bottom-4 right-4 bg-indigo-600 text-white p-4 rounded-full hover:bg-indigo-500 active:scale-95 transition-all shadow-xl disabled:opacity-30"
                >
                  <ICONS.Brain />
                </button>
              </div>

              {isThinking && (
                <div className="flex flex-col items-center justify-center py-12 gap-4 animate-in fade-in zoom-in-95 duration-500">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center text-indigo-400">
                       <ICONS.Brain />
                    </div>
                  </div>
                  <div className="text-center space-y-1">
                    <p className="text-indigo-300 font-black tracking-[0.3em] uppercase text-xs">Reasoning...</p>
                    <p className="text-white/30 text-[10px] uppercase tracking-widest">Accessing Deep Knowledge Base</p>
                  </div>
                </div>
              )}

              {thinkResponse && !isThinking && (
                <div className="p-8 rounded-[2.5rem] bg-white/5 border border-white/10 shadow-2xl animate-in slide-in-from-bottom-4 duration-500">
                  <div className="flex items-center gap-3 mb-4 opacity-50">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/20 flex items-center justify-center">
                      <ICONS.Brain />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest">Synthesis Result</span>
                  </div>
                  <div className="text-white/90 text-sm leading-relaxed whitespace-pre-wrap font-medium font-mono">
                    {thinkResponse}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default App;
