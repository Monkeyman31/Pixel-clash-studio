import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  HelpCircle,
  Keyboard,
  MapPin,
  Pause,
  Play,
  PlayCircle,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  HELP_CATALOG_ITEMS,
  HELP_TUTORIALS,
  HelpCatalogItem,
  HelpCategory,
  HelpDemoType,
} from '../utils/helpCatalog';

interface ToolGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFocusHelpId?: string | null;
  focusSearchNonce?: number;
  onLocateEntry?: (item: HelpCatalogItem) => void;
  onActivateWhatIsThis?: () => void;
}

const CATEGORIES: ('Todas' | HelpCategory)[] = [
  'Todas',
  'Herramientas',
  'Dibujo y Simetría',
  'Capas y Transformación',
  'Animación y Combate',
  'Referencias',
  'Interfaz y Proyecto',
];

interface UploadedHelpClip {
  url: string;
  isVideo: boolean;
  name: string;
}

const HelpVisualPlayer: React.FC<{
  item: HelpCatalogItem;
  uploadedClip?: UploadedHelpClip;
  onAttachClip: (itemId: string, file: File) => void;
  onRemoveClip: (itemId: string) => void;
}> = ({ item, uploadedClip, onAttachClip, onRemoveClip }) => {
  const [playing, setPlaying] = useState<boolean>(true);
  const [progress, setProgress] = useState<number>(0);
  const [chapterIdx, setChapterIdx] = useState<number>(0);
  const [showClip, setShowClip] = useState<boolean>(true);
  const clipInputRef = useRef<HTMLInputElement>(null);

  // Reset chapter & playback when switching help item
  useEffect(() => {
    setChapterIdx(0);
    setProgress(0);
    setPlaying(true);
    setShowClip(true);
  }, [item.id]);

  // Smooth RAF animation loop (cycle = 3.4s)
  useEffect(() => {
    if (!playing || (uploadedClip && showClip)) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      setProgress((prev) => (prev + dt / 3400) % 1);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, uploadedClip, showClip]);

  const chapters = item.chapters || [];
  const activeChapter = chapters[chapterIdx] || chapters[0] || null;
  const chapterId = activeChapter?.id || '';
  const p = progress; // 0..1
  const wave = Math.sin(p * Math.PI * 2);

  const renderAnimatedSvg = (demoType: HelpDemoType) => {
    switch (demoType) {
      case 'lasso': {
        // Phase 0..0.55: trace lasso arc around sprite arm; 0.55..0.72: close loop; 0.72..1: lift/shift arm cleanly
        const drawFrac = Math.min(1, p / 0.58);
        const closed = p >= 0.56;
        const lift = p > 0.68 ? Math.sin(((p - 0.68) / 0.32) * Math.PI) * 9 : 0;
        const dashOffset = -(p * 60);
        // Perimeter path points around extended right arm
        const totalLen = 148;
        const visibleDash = `${Math.max(4, drawFrac * totalLen)} ${totalLen}`;
        const cursorAngles = p * Math.PI * 2;
        const cx = 136 + Math.cos(cursorAngles) * 26;
        const cy = 44 + Math.sin(cursorAngles) * 18;
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <defs>
              <pattern id="lassoGrid" width="12" height="12" patternUnits="userSpaceOnUse">
                <path d="M 12 0 L 0 0 0 12" fill="none" stroke="rgba(148,163,184,0.1)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="240" height="112" fill="url(#lassoGrid)" />
            {/* Static sprite torso & head (stays untouched) */}
            <g opacity={0.92}>
              <rect x="64" y="18" width="22" height="20" rx="4" fill="#fbbf24" />
              <rect x="60" y="40" width="30" height="34" rx="4" fill="#22c55e" />
              <rect x="62" y="76" width="11" height="20" rx="2" fill="#3b82f6" />
              <rect x="77" y="76" width="11" height="20" rx="2" fill="#3b82f6" />
              <rect x="44" y="42" width="14" height="18" rx="3" fill="#ef4444" />
            </g>
            {/* Isolated Arm that moves cleanly once selected */}
            <g transform={`translate(${lift} ${-lift * 0.55})`}>
              <rect x="94" y="38" width="32" height="14" rx="4" fill="#ef4444" stroke={closed ? '#38bdf8' : 'none'} strokeWidth="1.2" />
              <rect x="124" y="35" width="14" height="14" rx="4" fill="#fca5a5" />
            </g>
            {/* Lasso freehand loop */}
            {!closed ? (
              <ellipse
                cx="116"
                cy="44"
                rx="32"
                ry="21"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray={visibleDash}
                strokeLinecap="round"
              />
            ) : (
              <ellipse
                cx={116 + lift}
                cy={44 - lift * 0.55}
                rx="32"
                ry="21"
                fill="rgba(56,189,248,0.14)"
                stroke="#38bdf8"
                strokeWidth="1.8"
                strokeDasharray="5 3"
                strokeDashoffset={dashOffset}
              />
            )}
            {/* Cursor indicator during trace */}
            {!closed && (
              <circle cx={Math.min(182, Math.max(84, cx - 20))} cy={cy} r="3.5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1" />
            )}
            <text x="10" y="104" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              {closed ? '2. Selección cerrada: mueve/aisla solo el brazo' : '1. Dibuja rodeando la parte (Q)'}
            </text>
          </svg>
        );
      }

      case 'layers_blend': {
        if (chapterId === 'masks') {
          const revealW = 24 + (Math.sin(p * Math.PI * 2) * 0.5 + 0.5) * 32;
          return (
            <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
              <rect x="18" y="16" width="112" height="28" rx="4" fill="#172033" stroke="#38bdf8" strokeWidth="1.5" />
              <rect x="26" y="22" width="16" height="16" rx="2" fill="#fbbf24" />
              <rect x="48" y="22" width="16" height="16" rx="2" fill="#0f172a" stroke="#fff" strokeWidth="1.2" />
              <rect x="48" y="22" width="8" height="16" rx="1" fill="#f8fafc" />
              <text x="72" y="33" fill="#e2e8f0" fontSize="8.5" fontFamily="monospace">Máscara</text>
              {/* Result preview showing non-destructive mask reveal */}
              <rect x="148" y="16" width="74" height="66" rx="4" fill="#0f172a" stroke="#334155" />
              <rect x="157" y="26" width={revealW} height="44" rx="3" fill="#fbbf24" opacity="0.88" />
              <rect x="157" y="26" width="56" height="44" rx="3" fill="none" stroke="#475569" strokeDasharray="3 2" />
              <text x="18" y="102" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
                Blanco = Muestra · Negro = Oculta sin borrar
              </text>
            </svg>
          );
        }

        if (chapterId === 'anim') {
          const activeF = Math.floor(p * 4) % 4;
          return (
            <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
              <rect x="16" y="14" width="208" height="20" rx="3" fill="#1e293b" stroke="#334155" />
              <circle cx="28" cy="24" r="4" fill="#38bdf8" />
              <text x="38" y="27" fill="#bae6fd" fontSize="8.5" fontFamily="monospace">Capa Global (Fondo en todos)</text>
              <rect x="16" y="38" width="208" height="22" rx="3" fill="#172033" stroke="#fbbf24" />
              <text x="24" y="52" fill="#fde68a" fontSize="8.5" fontFamily="monospace">Capa Pose (Cambia por frame)</text>
              {[0, 1, 2, 3].map((idx) => (
                <g key={idx}>
                  <rect
                    x={22 + idx * 50}
                    y="68"
                    width="42"
                    height="24"
                    rx="3"
                    fill={activeF === idx ? 'rgba(251,191,36,0.2)' : '#111726'}
                    stroke={activeF === idx ? '#fbbf24' : '#334155'}
                    strokeWidth={activeF === idx ? '1.6' : '1'}
                  />
                  <text x={34 + idx * 50} y="83" fill={activeF === idx ? '#fbbf24' : '#94a3b8'} fontSize="8.5" fontFamily="monospace">
                    F{idx + 1}
                  </text>
                </g>
              ))}
              <text x="16" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
                Sincronización por frame + capas globales
              </text>
            </svg>
          );
        }

        // Default Chapter 0: Grupos
        const pulse = Math.round(65 + (Math.sin(p * Math.PI * 2) * 0.5 + 0.5) * 35);
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <rect x="20" y="12" width="200" height="20" rx="3" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.4" />
            <text x="30" y="25" fill="#fbbf24" fontSize="8.5" fontFamily="monospace">📁 Carpeta Personaje ({pulse}%)</text>
            <rect x="34" y="36" width="186" height="17" rx="3" fill="#172033" stroke="#38bdf8" opacity={pulse / 100} />
            <text x="44" y="48" fill="#bae6fd" fontSize="8" fontFamily="monospace">└ Lineart</text>
            <rect x="34" y="56" width="186" height="17" rx="3" fill="#172033" stroke="#22c55e" opacity={pulse / 100} />
            <text x="44" y="68" fill="#86efac" fontSize="8" fontFamily="monospace">└ Sombras (Multiplicar)</text>
            <rect x="34" y="76" width="186" height="17" rx="3" fill="#172033" stroke="#a855f7" opacity={pulse / 100} />
            <text x="44" y="88" fill="#e9d5ff" fontSize="8" fontFamily="monospace">└ Color Base</text>
            <text x="20" y="106" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Arrastra capas dentro de carpetas para editar en grupo
            </text>
          </svg>
        );
      }

      case 'symmetry': {
        const dx = Math.round(wave * 14);
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <line x1="120" y1="8" x2="120" y2="96" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 3" />
            <rect x={68 + dx} y="30" width="12" height="12" fill="#fbbf24" rx="1" />
            <rect x={78 + dx} y="42" width="12" height="12" fill="#fbbf24" rx="1" />
            <rect x={160 - dx} y="30" width="12" height="12" fill="#38bdf8" rx="1" />
            <rect x={150 - dx} y="42" width="12" height="12" fill="#38bdf8" rx="1" />
            <text x="12" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Eje espejo + Réplica instantánea en vivo
            </text>
          </svg>
        );
      }

      case 'transform_rotate': {
        const deg = Math.round(wave * 24);
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <g transform={`translate(120 52) rotate(${deg})`}>
              <rect x="-32" y="-22" width="64" height="44" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" strokeWidth="1.6" />
              <rect x="-35" y="-25" width="6" height="6" fill="#fff" stroke="#0284c7" />
              <rect x="29" y="-25" width="6" height="6" fill="#fff" stroke="#0284c7" />
              <rect x="-35" y="19" width="6" height="6" fill="#fff" stroke="#0284c7" />
              <rect x="29" y="19" width="6" height="6" fill="#fff" stroke="#0284c7" />
              <circle cx="0" cy="0" r="4" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
            </g>
            <text x="12" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Arrastra fuera de esquina para rotar ({deg}°) · Shift 15°
            </text>
          </svg>
        );
      }

      case 'hitbox_combat': {
        const reach = Math.round((Math.sin(p * Math.PI * 2) * 0.5 + 0.5) * 18);
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <rect x="48" y="22" width="38" height="62" fill="rgba(34,197,94,0.22)" stroke="#22c55e" strokeWidth="1.6" />
            <rect x={80} y="34" width={42 + reach} height="22" fill="rgba(239,68,68,0.28)" stroke="#ef4444" strokeWidth="1.6" />
            <rect x="148" y="24" width="38" height="60" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeDasharray="3 2" />
            {reach > 12 && (
              <text x="132" y="24" fill="#fbbf24" fontSize="10" fontWeight="bold" fontFamily="monospace">
                HIT!
              </text>
            )}
            <text x="12" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Hurtbox (Verde) · Hitbox ataque (Rojo) · Dummy P2
            </text>
          </svg>
        );
      }

      case 'timeline_anim': {
        const curIdx = Math.floor(p * 4) % 4;
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <rect x="16" y="12" width="76" height="14" rx="2" fill="#0ea5e9" opacity="0.28" stroke="#38bdf8" />
            <text x="22" y="22" fill="#bae6fd" fontSize="8" fontFamily="monospace">Grupo: Ataque</text>
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect
                  x={16 + i * 52}
                  y="32"
                  width="44"
                  height="52"
                  rx="4"
                  fill={curIdx === i ? 'rgba(251,191,36,0.16)' : '#1e293b'}
                  stroke={curIdx === i ? '#fbbf24' : '#475569'}
                  strokeWidth={curIdx === i ? '1.8' : '1'}
                />
                <circle cx={38 + i * 52} cy={56 - (i === 1 ? 6 : i === 2 ? 10 : 0)} r="6" fill={curIdx === i ? '#fbbf24' : '#64748b'} />
                <text x={24 + i * 52} y="78" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">0.08s</text>
              </g>
            ))}
            <text x="16" y="104" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Reproducción temporal · Frame {curIdx + 1}/4
            </text>
          </svg>
        );
      }

      case 'references_board':
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <rect x="18" y="16" width="52" height="36" rx="3" fill="#1e293b" stroke="#64748b" />
            <rect x={84 + wave * 6} y="22" width="58" height="42" rx="3" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.6" />
            <rect x="160" y="14" width="46" height="32" rx="3" fill="#1e293b" stroke="#38bdf8" />
            <rect x="172" y="60" width="56" height="34" rx="2" fill="#090d16" stroke="#475569" />
            <rect x={186 + wave * 4} y="68" width="22" height="14" fill="none" stroke="#fbbf24" strokeWidth="1" />
            <text x="14" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Mesa Infinita: Zoom, Rotación y Minimapa
            </text>
          </svg>
        );

      case 'eyedropper_loupe':
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <circle cx={80 + wave * 8} cy="50" r="28" fill="#1e293b" stroke="#fbbf24" strokeWidth="2" />
            <rect x={74 + wave * 8} y="44" width="12" height="12" fill="#f43f5e" stroke="#fff" strokeWidth="1.2" />
            <rect x="132" y="24" width="84" height="18" rx="3" fill="#f43f5e" />
            <rect x="132" y="48" width="38" height="16" rx="2" fill="#fb7185" />
            <rect x="178" y="48" width="38" height="16" rx="2" fill="#9f1239" />
            <text x="14" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Cuentagotas Pro: Lupa exacta + tonos de sombra
            </text>
          </svg>
        );

      case 'vector_curve':
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <path d={`M 32 76 C ${68 + wave * 12} 18, 162 ${84 - wave * 12}, 208 28`} fill="none" stroke="#38bdf8" strokeWidth="2.5" />
            <line x1="32" y1="76" x2={68 + wave * 12} y2="18" stroke="#94a3b8" strokeDasharray="2 2" />
            <line x1="208" y1="28" x2="162" y2={84 - wave * 12} stroke="#94a3b8" strokeDasharray="2 2" />
            <circle cx="32" cy="76" r="4.5" fill="#fbbf24" />
            <circle cx="208" cy="28" r="4.5" fill="#fbbf24" />
            <circle cx={68 + wave * 12} cy="18" r="3.5" fill="#fff" />
            <circle cx="162" cy={84 - wave * 12} r="3.5" fill="#fff" />
            <text x="14" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Nodos Bézier editables antes de rasterizar a píxeles
            </text>
          </svg>
        );

      case 'workspace_ui':
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <rect x="14" y="14" width="32" height="74" rx="3" fill="#1e293b" stroke="#fbbf24" />
            <rect x="52" y="14" width="122" height="52" rx="3" fill="#0b101b" stroke="#334155" />
            <rect x="180" y="14" width="46" height="74" rx="3" fill="#1e293b" stroke="#38bdf8" />
            <rect x="52" y="70" width="122" height="18" rx="3" fill="#172033" stroke="#475569" />
            <text x="14" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Acopla, flota o maximiza paneles libremente
            </text>
          </svg>
        );

      default: {
        const step = Math.floor(p * 5);
        return (
          <svg viewBox="0 0 240 112" className="w-full h-36 rounded-lg bg-[#0b0e18] border border-slate-700/80">
            <defs>
              <pattern id="pixGrid" width="12" height="12" patternUnits="userSpaceOnUse">
                <path d="M 12 0 L 0 0 0 12" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="240" height="112" fill="url(#pixGrid)" />
            <rect x="60" y="36" width="12" height="12" fill="#fbbf24" />
            {step >= 1 && <rect x="72" y="48" width="12" height="12" fill="#fbbf24" />}
            {step >= 2 && <rect x="84" y="48" width="12" height="12" fill="#fbbf24" />}
            {step >= 3 && <rect x="96" y="36" width="12" height="12" fill="#fbbf24" />}
            {step >= 4 && <rect x="108" y="24" width="12" height="12" fill="#38bdf8" />}
            <text x="14" y="105" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
              Pixel-Perfect · Cuadrícula 1:1 sin bordes dobles
            </text>
          </svg>
        );
      }
    }
  };

  return (
    <div className="rounded-xl bg-[#0e121f] border border-[#25304c] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
          Demo Visual Interactiva
        </span>
        <div className="flex items-center gap-1.5">
          <input
            ref={clipInputRef}
            type="file"
            accept="image/gif,image/webp,video/mp4,video/webm,.gif,.webp,.mp4,.webm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) {
                onAttachClip(item.id, f);
                setShowClip(true);
              }
            }}
            className="sr-only"
          />
          {uploadedClip && (
            <>
              <button
                type="button"
                onClick={() => setShowClip((v) => !v)}
                className="px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/15 text-[10px] font-semibold text-sky-200 cursor-pointer"
              >
                {showClip ? 'Ver Demo Vectorial' : 'Ver Clip Cargado'}
              </button>
              <button
                type="button"
                onClick={() => onRemoveClip(item.id)}
                className="p-1 rounded border border-rose-500/35 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                title="Quitar clip tutorial"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => clipInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
            title="Cargar un clip ligero GIF, WebP, MP4 o WebM para esta herramienta"
          >
            <Upload className="w-3 h-3 text-amber-400" />
            <span>{uploadedClip ? 'Cambiar Clip' : 'Cargar GIF / Video'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Chapters (for multi-concept panels like Layers & Modes) */}
      {chapters.length > 0 && !(uploadedClip && showClip) && (
        <div className="space-y-1">
          <div className="grid grid-cols-3 gap-1">
            {chapters.map((ch, idx) => {
              const active = idx === chapterIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChapterIdx(idx);
                    setProgress(0);
                    setPlaying(true);
                  }}
                  className={`py-1 px-2 rounded border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
                      : 'bg-[#151a2a] text-slate-300 border-[#28324e] hover:text-white'
                  }`}
                >
                  {ch.title}
                </button>
              );
            })}
          </div>
          {activeChapter && (
            <p className="text-[11px] text-slate-300 leading-snug px-0.5">
              {activeChapter.caption}
            </p>
          )}
        </div>
      )}

      {/* Visual Player Viewport */}
      {uploadedClip && showClip ? (
        <div className="rounded-lg bg-black/50 border border-slate-700 overflow-hidden flex flex-col items-center">
          {uploadedClip.isVideo ? (
            <video
              src={uploadedClip.url}
              autoPlay
              loop
              muted
              playsInline
              controls
              className="w-full max-h-44 object-contain"
            />
          ) : (
            <img
              src={uploadedClip.url}
              alt={uploadedClip.name}
              className="w-full max-h-44 object-contain"
            />
          )}
          <div className="w-full px-2.5 py-1 bg-[#111524] border-t border-slate-800 text-[10px] font-mono text-slate-400 truncate">
            Clip tutorial: {uploadedClip.name}
          </div>
        </div>
      ) : (
        <>
          {renderAnimatedSvg(item.demoType)}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              className="px-2 py-1 rounded border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-amber-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{playing ? 'Pausar' : 'Reproducir'}</span>
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(progress * 100)}
              onChange={(e) => {
                setPlaying(false);
                setProgress(Number(e.target.value) / 100);
              }}
              className="flex-1 accent-amber-400 cursor-pointer"
              aria-label="Progreso de demostración"
            />
            <span className="text-[10px] font-mono text-slate-400 tabular-nums w-8 text-right">
              {Math.round(progress * 100)}%
            </span>
          </div>
        </>
      )}
    </div>
  );
};

export const ToolGuideModal: React.FC<ToolGuideModalProps> = ({
  isOpen,
  onClose,
  initialFocusHelpId,
  focusSearchNonce,
  onLocateEntry,
  onActivateWhatIsThis,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'tutorials'>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<'Todas' | HelpCategory>('Todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(HELP_CATALOG_ITEMS[0]?.id || 'tool.pencil');
  const [uploadedClips, setUploadedClips] = useState<Record<string, UploadedHelpClip>>({});
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const uploadedClipsRef = useRef<Record<string, UploadedHelpClip>>({});
  uploadedClipsRef.current = uploadedClips;

  useEffect(() => {
    return () => {
      Object.values(uploadedClipsRef.current).forEach((clip) => {
        try {
          URL.revokeObjectURL(clip.url);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const handleAttachClip = (itemId: string, file: File) => {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name);
    setUploadedClips((prev) => {
      const old = prev[itemId];
      if (old) {
        try {
          URL.revokeObjectURL(old.url);
        } catch {
          // ignore
        }
      }
      return { ...prev, [itemId]: { url, isVideo, name: file.name } };
    });
  };

  const handleRemoveClip = (itemId: string) => {
    setUploadedClips((prev) => {
      const old = prev[itemId];
      if (old) {
        try {
          URL.revokeObjectURL(old.url);
        } catch {
          // ignore
        }
      }
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  useEffect(() => {
    if (isOpen && initialFocusHelpId) {
      const exact = HELP_CATALOG_ITEMS.find((i) => i.id === initialFocusHelpId);
      if (exact) {
        setActiveTab('catalog');
        setSelectedCategory('Todas');
        setSearchQuery('');
        setSelectedId(exact.id);
      }
    }
  }, [isOpen, initialFocusHelpId]);

  useEffect(() => {
    if (isOpen && focusSearchNonce) {
      setActiveTab('catalog');
      setSelectedCategory('Todas');
      window.setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 40);
    }
  }, [isOpen, focusSearchNonce]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HELP_CATALOG_ITEMS.filter((item) => {
      const matchesCat = selectedCategory === 'Todas' || item.category === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        (item.searchKeywords && item.searchKeywords.toLowerCase().includes(q)) ||
        (item.locationHierarchy && item.locationHierarchy.some((seg) => seg.toLowerCase().includes(q))) ||
        (item.panelLocation && item.panelLocation.toLowerCase().includes(q)) ||
        (item.menuLocation && item.menuLocation.toLowerCase().includes(q)) ||
        (item.controlsLocation && item.controlsLocation.toLowerCase().includes(q)) ||
        item.description.toLowerCase().includes(q) ||
        item.hotkey.toLowerCase().includes(q) ||
        item.useCases.some((u) => u.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, searchQuery]);

  const selectedItem =
    filteredItems.find((i) => i.id === selectedId) ||
    filteredItems[0] ||
    HELP_CATALOG_ITEMS.find((i) => i.id === selectedId) ||
    HELP_CATALOG_ITEMS[0];

  if (!isOpen) return null;

  return (
    <div
      data-what-is-this-ui="true"
      className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onMouseDown={onClose}
    >
      <div
        className="bg-[#121521] border border-[#2a324a] rounded-xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#242b40] bg-[#0f121d] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-400/15 text-amber-400 border border-amber-400/30">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Manual Interactivo &amp; Buscador de Herramientas
              </h3>
              <p className="text-[11px] text-slate-400">
                Descubre dónde está cada función, qué hace, ejemplos visuales y acceso directo al espacio de trabajo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onActivateWhatIsThis && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.requestAnimationFrame(() => onActivateWhatIsThis());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-xs font-semibold cursor-pointer"
                title="Pasa el cursor sobre cualquier parte del programa para identificarla (F1)"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Modo &quot;¿Dónde está?&quot; (F1)
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Cerrar manual"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top Bar: Tabs + Search */}
        <div className="px-5 py-3 border-b border-[#21273b] bg-[#10131e] flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#0b0e17] p-1 rounded-lg border border-[#242b40]">
              <button
                onClick={() => setActiveTab('catalog')}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'catalog'
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                Buscar Herramienta ({HELP_CATALOG_ITEMS.length})
              </button>
              <button
                onClick={() => setActiveTab('tutorials')}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'tutorials'
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Tutoriales Rápidos ({HELP_TUTORIALS.length})
              </button>
            </div>

            {activeTab === 'catalog' && (
              <div className="relative flex-1 min-w-[230px] max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="¿Dónde está...? Ej. Cámara, Temblor, Keyframes, Simetría, Ctrl+T..."
                  className="w-full bg-[#161a28] border border-[#2a334d] rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {activeTab === 'catalog' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-amber-400/20 border-amber-400 text-amber-200 font-semibold'
                      : 'bg-[#151926] border-[#252c40] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        {activeTab === 'catalog' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[310px_1fr] overflow-hidden">
            {/* Left Results List */}
            <div className="border-r border-[#21273b] bg-[#0e111a] overflow-y-auto p-2.5 space-y-1">
              {filteredItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No se encontraron herramientas para &quot;{searchQuery}&quot;.
                </div>
              ) : (
                filteredItems.map((item) => {
                  const isSel = selectedItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-amber-400/15 border-amber-400/70 text-white'
                          : 'bg-transparent border-transparent hover:bg-slate-800/60 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{item.name}</span>
                        {item.hotkey && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 shrink-0">
                            {item.hotkey}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{item.location}</div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Detail Inspector */}
            {selectedItem && (
              <div className="overflow-y-auto p-5 space-y-4 bg-[#121521]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      {selectedItem.category}
                    </div>
                    <h4 className="text-base font-bold text-white mt-0.5">{selectedItem.name}</h4>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedItem.hotkey && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d101b] border border-slate-700 text-amber-300 font-mono text-xs font-bold">
                        <Keyboard className="w-3.5 h-3.5" />
                        {selectedItem.hotkey}
                      </div>
                    )}
                    {onLocateEntry && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          window.requestAnimationFrame(() => onLocateEntry(selectedItem));
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer shadow-lg"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Mostrar ubicación
                      </button>
                    )}
                  </div>
                </div>

                {/* Hierarchical Breadcrumb Path */}
                {selectedItem.locationHierarchy && selectedItem.locationHierarchy.length > 0 && (
                  <div className="px-3 py-2 rounded-lg bg-[#0d101b] border border-[#26304b] flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-slate-400 mr-1">Ruta exacta:</span>
                    {selectedItem.locationHierarchy.map((step, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && <span className="text-slate-500">→</span>}
                        <span className={i === selectedItem.locationHierarchy!.length - 1 ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                          {step}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* Visual Interactive Demo Player */}
                <HelpVisualPlayer
                  item={selectedItem}
                  uploadedClip={uploadedClips[selectedItem.id]}
                  onAttachClip={handleAttachClip}
                  onRemoveClip={handleRemoveClip}
                />

                {/* Description */}
                <div className="p-3 rounded-lg bg-[#161a28] border border-[#242c42] space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    ¿Qué hace?
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{selectedItem.description}</p>
                </div>

                {/* Location & How to Access */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-[#161a28] border border-[#242c42] space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      Dónde se encuentra
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{selectedItem.location}</p>
                    {(selectedItem.panelLocation || selectedItem.menuLocation || selectedItem.controlsLocation) && (
                      <div className="pt-1.5 border-t border-[#242c42] space-y-1 text-[11px] text-slate-300">
                        {selectedItem.panelLocation && (
                          <div><span className="text-slate-400 font-semibold">Panel:</span> {selectedItem.panelLocation}</div>
                        )}
                        {selectedItem.menuLocation && (
                          <div><span className="text-slate-400 font-semibold">Menú:</span> {selectedItem.menuLocation}</div>
                        )}
                        {selectedItem.controlsLocation && (
                          <div><span className="text-slate-400 font-semibold">Controles:</span> {selectedItem.controlsLocation}</div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="p-3 rounded-lg bg-[#161a28] border border-[#242c42] space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Cómo acceder
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{selectedItem.howToAccess}</p>
                  </div>
                </div>

                {/* Use Cases */}
                <div className="p-3 rounded-lg bg-[#161a28] border border-[#242c42] space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Ejemplos prácticos de uso
                  </div>
                  <ul className="space-y-1.5">
                    {selectedItem.useCases.map((u, idx) => (
                      <li key={idx} className="text-xs text-slate-300 flex items-start gap-2">
                        <span className="text-amber-400 font-bold">•</span>
                        <span>{u}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Quick Tutorials Tab */
          <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#121521]">
            {HELP_TUTORIALS.map((tut) => (
              <div
                key={tut.id}
                className="rounded-xl border border-[#273049] bg-[#161a28] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                    {tut.level}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{tut.duration}</span>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">{tut.title}</h4>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{tut.summary}</p>
                </div>

                <div className="space-y-2.5 flex-1">
                  {tut.steps.map((step, i) => {
                    const targetItem = step.targetHelpId
                      ? HELP_CATALOG_ITEMS.find((h) => h.id === step.targetHelpId)
                      : undefined;
                    return (
                      <div key={i} className="p-2.5 rounded-lg bg-[#10131e] border border-[#22283d] space-y-1">
                        <div className="text-[11px] font-bold text-slate-100">{step.title}</div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{step.detail}</p>
                        {targetItem && onLocateEntry && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              window.requestAnimationFrame(() => onLocateEntry(targetItem));
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                          >
                            <Compass className="w-3 h-3" />
                            Mostrar ubicación ({targetItem.name})
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#242b40] bg-[#0f121d] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            Consejo: Pulsa <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono font-bold">F1</kbd> en cualquier momento para inspeccionar botones al pasar el cursor.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Cerrar Manual
          </button>
        </div>
      </div>
    </div>
  );
};
