'use client';

import { useCallback, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileAudio,
  FileImage,
  FileVideo,
  File as FileIcon,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { UnicornFrame } from './components/UnicornFrame';
import { convertImageClientSide } from './lib/image-convert';

type MediaKind = 'audio' | 'image' | 'video' | 'other';

interface QueueItem {
  id: string;
  file: File;
  kind: MediaKind;
  sourceExt: string;
  targetFormat: string;
  status: 'idle' | 'converting' | 'done' | 'error';
  progress: number;
  outputUrl?: string;
  outputName?: string;
  error?: string;
}

const AUDIO_FORMATS = ['MP3', 'WAV', 'FLAC', 'M4A', 'AAC', 'OGG'];
const IMAGE_FORMATS = ['PNG', 'JPG', 'WEBP', 'PDF'];
const VIDEO_FORMATS = ['MP4', 'WEBM', 'MOV', 'GIF', 'MP3', 'WAV'];

function detectKind(file: File): MediaKind {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (file.type.startsWith('audio/') || ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'aiff'].includes(ext)) {
    return 'audio';
  }
  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext)) {
    return 'image';
  }
  if (file.type.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return 'video';
  }
  return 'other';
}

function defaultTargetFor(kind: MediaKind, ext: string): string {
  const upper = ext.toUpperCase();
  if (kind === 'audio') return upper === 'MP3' ? 'WAV' : 'MP3';
  if (kind === 'image') return upper === 'PNG' ? 'JPG' : 'PNG';
  if (kind === 'video') return upper === 'MP4' ? 'MP3' : 'MP4';
  return 'MP3';
}

function formatsForKind(kind: MediaKind): string[] {
  if (kind === 'audio') return AUDIO_FORMATS;
  if (kind === 'image') return IMAGE_FORMATS;
  if (kind === 'video') return VIDEO_FORMATS;
  return [...AUDIO_FORMATS, ...IMAGE_FORMATS];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileConverterApp() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [engineStatus, setEngineStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ffmpegRef = useRef<any>(null);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (!arr.length) return;
    const next: QueueItem[] = arr.map((file) => {
      const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
      const kind = detectKind(file);
      return {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        kind,
        sourceExt: ext,
        targetFormat: defaultTargetFor(kind, ext),
        status: 'idle',
        progress: 0,
      };
    });
    setItems((prev) => [...prev, ...next]);
  }, []);

  const loadFFmpeg = useCallback(async () => {
    if (ffmpegRef.current && ffmpegRef.current.loaded) return ffmpegRef.current;
    setEngineStatus('Loading FFmpeg WASM engine…');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { toBlobURL } = await import('@ffmpeg/util');
    const ffmpeg = new FFmpeg();
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    });
    ffmpegRef.current = ffmpeg;
    setEngineStatus(null);
    return ffmpeg;
  }, []);

  const triggerDownload = (url: string, name: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const convertItem = useCallback(
    async (item: QueueItem) => {
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, status: 'converting', progress: 15, error: undefined } : it
        )
      );

      try {
        const fmt = item.targetFormat.toUpperCase();
        const rawName = item.file.name;
        const dotIdx = rawName.lastIndexOf('.');
        const baseName = dotIdx > 0 ? rawName.substring(0, dotIdx) : rawName;
        const outExt = fmt.toLowerCase();
        const extra = outExt === 'mp3' ? ' (320kbps)' : '';
        const outputName = `${baseName}${extra}.${outExt}`;

        let blob: Blob;

        if (
          item.kind === 'image' &&
          (['PNG', 'JPG', 'WEBP', 'PDF'] as string[]).includes(fmt)
        ) {
          blob = await convertImageClientSide(
            item.file,
            fmt as 'PNG' | 'JPG' | 'WEBP' | 'PDF'
          );
        } else {
          const { fetchFile } = await import('@ffmpeg/util');
          const ffmpeg = await loadFFmpeg();
          const inName = `in_${item.id}.${item.sourceExt.toLowerCase()}`;
          const outName = `out_${item.id}.${outExt}`;

          const onProg = ({ progress }: { progress: number }) => {
            const pct = Math.min(96, Math.max(20, Math.round(progress * 100)));
            setItems((prev) =>
              prev.map((it) => (it.id === item.id ? { ...it, progress: pct } : it))
            );
          };
          ffmpeg.on('progress', onProg);

          await ffmpeg.writeFile(inName, await fetchFile(item.file));
          // deVee Boutique Label MP3 standard: 320kbps CBR @ 44.1kHz stereo
          const args =
            fmt === 'MP3'
              ? ['-i', inName, '-b:a', '320k', '-ar', '44100', '-ac', '2', outName]
              : ['-i', inName, outName];
          await ffmpeg.exec(args);
          const data = await ffmpeg.readFile(outName);
          ffmpeg.off('progress', onProg);

          try {
            await ffmpeg.deleteFile(inName);
            await ffmpeg.deleteFile(outName);
          } catch {}

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          blob = new Blob([data as any]);
        }

        const outUrl = URL.createObjectURL(blob);
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, status: 'done', progress: 100, outputUrl: outUrl, outputName }
              : it
          )
        );
        triggerDownload(outUrl, outputName);
      } catch (err) {
        console.error(err);
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'error',
                  progress: 0,
                  error: 'Conversion failed — try another target format.',
                }
              : it
          )
        );
      }
    },
    [loadFFmpeg]
  );

  const handleConvertAll = async () => {
    if (isBatchRunning) return;
    setIsBatchRunning(true);
    const pending = items.filter((it) => it.status !== 'done');
    for (const item of pending) {
      await convertItem(item);
    }
    setIsBatchRunning(false);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const isActive = items.length > 0;
  const pendingCount = items.filter((i) => i.status !== 'done').length;

  return (
    <div
      className="relative z-10 min-h-[100dvh] bg-black text-[#f4f4f6] flex flex-col"
      dir="ltr"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
        aria-label="Upload files to convert"
      />

      <section
        aria-label="File Converter Studio"
        className="h-[100dvh] min-h-[600px] w-full flex flex-col pt-[72px] px-3 pb-3 sm:px-5 sm:pb-5"
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
          }}
          className="relative flex-1 w-full rounded-[6px] bg-[#040407] overflow-hidden flex flex-col"
        >
          <UnicornFrame
            mode={isActive ? 'editor' : 'hero'}
            isDraggingFile={isDraggingFile}
          />

          {!isActive ? (
            /* ─────────────── UPLOAD STATE ─────────────── */
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 sm:px-10">
              <div className="px-2.5 py-1 rounded-[4px] bg-[#040407]/80 border border-white/[0.11] text-[10px] sm:text-[11px] text-white/60 tracking-wide mb-5">
                <span className="text-red-400 mr-1.5">•</span>
                WAV → MP3 320k · PNG → PDF · Batch Ready
              </div>

              <h1 className="text-[32px] sm:text-[52px] md:text-[58px] font-medium tracking-[-0.035em] leading-[1.05] text-white max-w-[680px]">
                <span className="hidden sm:inline">
                  Convert Audio &amp; Files
                  <br />
                  in One{' '}
                  <span className="font-editorial font-normal text-[58px] md:text-[66px] tracking-normal text-red-50">
                    Drop
                  </span>
                </span>
                <span className="sm:hidden">
                  Convert Files in
                  <br />
                  One{' '}
                  <span className="font-editorial font-normal text-[38px] tracking-normal text-red-50">
                    Drop
                  </span>
                </span>
              </h1>

              <p className="mt-3.5 text-[12px] sm:text-[14px] text-white/45 max-w-[440px] leading-relaxed">
                Studio 320kbps MP3, WAV, FLAC, PNG, JPG, WebP, PDF, and video conversions — batch support, 100% private in browser.
              </p>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-7 px-6 py-2.5 rounded-[5px] bg-[#ef4444] hover:bg-[#f87171] active:bg-[#dc2626] text-white text-[13px] font-medium tracking-[-0.01em] transition-colors cursor-pointer"
              >
                Choose files
              </button>

              <p className="mt-4 font-mono text-[10px] tracking-[0.14em] uppercase text-white/30">
                {isDraggingFile
                  ? 'Drop files to add to queue'
                  : 'AUDIO · IMAGE · VIDEO · PDF — single or batch drop'}
              </p>
            </div>
          ) : (
            /* ─────────────── ACTIVE CONVERTER QUEUE ─────────────── */
            <div className="relative z-10 flex flex-col flex-1 justify-between px-5 py-6 md:px-12 md:py-8 min-h-0 gap-3">
              {/* Top Utility Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-[4px] bg-[#0b0b0f]/90 border border-white/[0.1] font-mono text-[10px] text-white/75">
                    {items.length} {items.length === 1 ? 'File' : 'Files'}
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-[4px] bg-[#0b0b0f]/90 hover:bg-white/[0.09] border border-white/[0.1] text-[10px] sm:text-[11px] text-white/70 hover:text-white cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add More
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      items.forEach((i) => i.outputUrl && URL.revokeObjectURL(i.outputUrl));
                      setItems([]);
                    }}
                    className="px-2 py-1 rounded-[4px] text-[10px] sm:text-[11px] text-white/35 hover:text-white/75 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {engineStatus && (
                    <span className="hidden sm:inline font-mono text-[10px] text-red-300">
                      {engineStatus}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isBatchRunning || pendingCount === 0}
                    onClick={handleConvertAll}
                    className="hidden md:flex items-center gap-1.5 px-4 py-1.5 rounded-[5px] bg-[#ef4444] hover:bg-[#f87171] active:bg-[#dc2626] text-white text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {isBatchRunning ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Converting…
                      </>
                    ) : pendingCount === 0 ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        All Done
                      </>
                    ) : (
                      `Convert ${pendingCount > 1 ? `All (${pendingCount})` : 'File'}`
                    )}
                  </button>
                </div>
              </div>

              {/* Queue List */}
              <div className="flex-1 overflow-y-auto min-h-0 max-w-3xl w-full mx-auto space-y-2.5 pr-1">
                {items.map((item) => {
                  const Icon =
                    item.kind === 'audio'
                      ? FileAudio
                      : item.kind === 'image'
                      ? FileImage
                      : item.kind === 'video'
                      ? FileVideo
                      : FileIcon;
                  const formats = formatsForKind(item.kind);

                  return (
                    <div
                      key={item.id}
                      className="rounded-[6px] bg-[#0b0b0f]/92 border border-white/[0.1] p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-[4px] bg-red-500/15 border border-red-400/30 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-red-400" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[12px] sm:text-[13px] font-medium text-white truncate">
                              {item.file.name}
                            </div>
                            <div className="font-mono text-[9.5px] text-white/40">
                              {item.sourceExt} · {formatBytes(item.file.size)}
                              {item.targetFormat === 'MP3' && ' · 320kbps 44.1kHz Stereo'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.status === 'done' && item.outputUrl && item.outputName ? (
                            <button
                              type="button"
                              onClick={() => triggerDownload(item.outputUrl!, item.outputName!)}
                              className="px-2.5 py-1 rounded-[4px] bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-[10px] flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" /> Save
                            </button>
                          ) : item.status === 'converting' ? (
                            <span className="font-mono text-[10px] text-red-300 flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" /> {item.progress}%
                            </span>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove file"
                            className="p-1.5 rounded-[4px] text-white/35 hover:text-red-400 hover:bg-white/[0.05] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Format Selector Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-white/35 mr-1">
                          To:
                        </span>
                        {formats.map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            disabled={item.status === 'converting'}
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id
                                    ? { ...it, targetFormat: fmt, status: 'idle', progress: 0 }
                                    : it
                                )
                              )
                            }
                            className={`px-2.5 py-1 rounded-[4px] font-mono text-[10px] transition-colors cursor-pointer ${
                              item.targetFormat === fmt
                                ? 'bg-red-500/20 text-red-200 border border-red-400/45'
                                : 'bg-white/[0.04] text-white/50 hover:text-white border border-white/[0.07]'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>

                      {item.status === 'converting' && (
                        <div className="w-full h-[2px] bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#ef4444] transition-all duration-200"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}

                      {item.error && (
                        <div className="text-[11px] text-red-300">{item.error}</div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Mobile Primary Convert Button */}
              <button
                type="button"
                disabled={isBatchRunning || pendingCount === 0}
                onClick={handleConvertAll}
                className="md:hidden w-full py-2.5 rounded-[5px] bg-[#ef4444] active:bg-[#dc2626] text-white text-[12px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {isBatchRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {engineStatus || 'Converting…'}
                  </>
                ) : pendingCount === 0 ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> All Converted
                  </>
                ) : (
                  `Convert ${pendingCount > 1 ? `All (${pendingCount})` : 'File'}`
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Discreet Below-the-Fold SEO Strip */}
      <footer className="w-full bg-black border-t border-white/[0.07] px-6 py-14 sm:px-10">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-red-400/90 mb-2">
                01 · Label-Spec MP3
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                WAV to 320kbps MP3 &amp; FLAC
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Convert studio masters directly into 320kbps CBR 44.1kHz stereo MP3, lossless WAV/FLAC, M4A, AAC, or OGG right inside your browser.
              </p>
            </div>
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-red-400/90 mb-2">
                02 · Instant Image &amp; PDF
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                PNG, JPG, WebP &amp; PDF
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Convert cover art, press photos, and documents between PNG, JPG, WebP, and single-page PDF in milliseconds with batch queue support.
              </p>
            </div>
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-red-400/90 mb-2">
                03 · Zero Server Upload
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                100% Private Local Processing
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Powered by client-side Canvas &amp; FFmpeg WebAssembly — your unreleased masters, stems, and contracts never leave your device.
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-white/35">
            <span>File Converter — Free Audio, Image &amp; PDF Converter by deVee Studio</span>
            <a
              href="https://www.devee-music.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/50 hover:text-red-400 transition-colors"
            >
              More Free Tools at devee-music.com →
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
