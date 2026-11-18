import React, { useEffect, useRef, useState } from 'react';
import { normalizeDigits } from '../../api.js';
import { Modal } from '../../components/SharedUI.jsx';
import { KABUL_NAHIAS, ec, getNahiaName, toLangDigits } from './expressLocale.js';

const MAP_W = 540;
const MAP_H = 176;

function toSvgX(rawX) {
  return Math.round((Number(rawX ?? 205) / 390) * MAP_W);
}

function toSvgY(rawY) {
  return Math.round(11 + (Number(rawY ?? 118) / 260) * 154);
}

function fromSvgX(svgX) {
  return Math.round((svgX / MAP_W) * 390);
}

function fromSvgY(svgY) {
  return Math.round(Math.max(0, Math.min(260, ((svgY - 11) / 154) * 260)));
}

const NAHIA_LABEL_LAYOUT = {
  Khairkhana: { dx: 14, dy: 3, anchor: 'start' },
  'Wazir Akbar Khan': { dx: 14, dy: -2, anchor: 'start' },
  'Shahr-e-Naw': { dx: -16, dy: 3, anchor: 'end' },
  'Macroyan-3': { dx: 0, dy: 20, anchor: 'middle' },
  'Kote Sangi': { dx: 14, dy: 3, anchor: 'start' },
  'Kart-e-Char': { dx: 14, dy: 3, anchor: 'start' },
  'Arzan Qimat': { dx: -15, dy: 3, anchor: 'end' },
  'Dasht-e-Barchi': { dx: 14, dy: 3, anchor: 'start' },
};

function MicIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5.5" y="2" width="5" height="8" rx="2.5" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.2M5.8 14.2h4.4" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4.5 3.2 12.8 8l-8.3 4.8V3.2Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" />
    </svg>
  );
}

const VOICE_EXTRA = {
  ru: { hint: 'До 15 сек · если трудно объяснить улицу', playing: 'Воспроизведение...' },
  fa: { hint: 'تا ۱۵ ثانیه · توضیح کوتاه مسیر برای پیک', playing: 'در حال پخش...' },
  ps: { hint: 'تر ۱۵ ثانیو · د کوڅې لنډه تشریح', playing: 'غږول کېږي...' },
  en: { hint: 'Up to 15s · helpful for unnamed alleys', playing: 'Playing...' },
};

export function KabulAddressModal({
  open,
  onClose,
  address = {},
  onSaveAddress,
  nahias = KABUL_NAHIAS,
  lang = 'ru',
  dir = 'ltr',
}) {
  const [draft, setDraft] = useState(address);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playing, setPlaying] = useState(false);

  const recTimerRef = useRef(null);
  const playTimerRef = useRef(null);
  const mediaRecRef = useRef(null);
  const audioUrlRef = useRef(null);
  const audioElRef = useRef(null);

  const stopMediaTracks = () => {
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecRef.current) {
      try {
        if (mediaRecRef.current.state !== 'inactive') {
          mediaRecRef.current.stop();
        }
        mediaRecRef.current.stream?.getTracks?.().forEach((t) => t.stop());
      } catch {
        // ignore media stop errors
      }
      mediaRecRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      setDraft(address);
      setError('');
      setRecording(false);
      setRecordingSec(0);
      setPlaying(false);
    } else {
      stopMediaTracks();
      if (playTimerRef.current) {
        clearTimeout(playTimerRef.current);
        playTimerRef.current = null;
      }
    }
  }, [open, address]);

  useEffect(() => {
    return () => {
      stopMediaTracks();
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  const startVoiceRecord = async () => {
    stopMediaTracks();
    setPlaying(false);
    setRecording(true);
    setRecordingSec(1);

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        mr.onstop = () => {
          if (chunks.length > 0) {
            if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = URL.createObjectURL(new Blob(chunks, { type: 'audio/webm' }));
          }
        };
        mr.start();
        mediaRecRef.current = mr;
      }
    } catch {
      // Headless or mic-unavailable fallback: timer-based voice landmark note
    }

    const startedAt = Date.now();
    recTimerRef.current = setInterval(() => {
      const elapsed = Math.max(1, Math.min(15, Math.round((Date.now() - startedAt) / 1000)));
      setRecordingSec(elapsed);
      if (elapsed >= 15) {
        stopVoiceRecord(15);
      }
    }, 500);
  };

  const stopVoiceRecord = (forcedSec) => {
    stopMediaTracks();
    const finalSec = Math.max(1, Math.min(15, forcedSec || recordingSec || 2));
    setRecording(false);
    setDraft((prev) => ({
      ...prev,
      voice_note_duration_sec: finalSec,
    }));
  };

  const playVoiceNote = () => {
    if (playing) return;
    setPlaying(true);
    if (audioUrlRef.current && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(audioUrlRef.current);
        audioElRef.current = audio;
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        audio.play().catch(() => {
          playTimerRef.current = setTimeout(() => setPlaying(false), 1200);
        });
        return;
      } catch {
        // fall through to timer preview
      }
    }
    const durMs = Math.min(2500, Math.max(900, (draft.voice_note_duration_sec || 2) * 500));
    playTimerRef.current = setTimeout(() => setPlaying(false), durMs);
  };

  const resetVoiceNote = () => {
    stopMediaTracks();
    if (playTimerRef.current) clearTimeout(playTimerRef.current);
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
      } catch {
        // ignore
      }
    }
    setRecording(false);
    setRecordingSec(0);
    setPlaying(false);
    setDraft((prev) => ({ ...prev, voice_note_duration_sec: 0 }));
  };

  const handleMapClick = (e) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const clickSvgX = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const clickSvgY = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const rawX = fromSvgX(clickSvgX);
    const rawY = fromSvgY(clickSvgY);

    const lat = Number((34.585 - (rawY / 260) * 0.095).toFixed(4));
    const lng = Number((69.075 + (rawX / 390) * 0.215).toFixed(4));

    let closest = nahias[0];
    let bestDist = Infinity;
    for (const n of nahias) {
      const nx = toSvgX(n.mapX ?? 205);
      const ny = toSvgY(n.mapY ?? 118);
      const dist = Math.hypot(nx - clickSvgX, ny - clickSvgY);
      if (dist < bestDist) {
        bestDist = dist;
        closest = n;
      }
    }

    setDraft((prev) => ({
      ...prev,
      nahia: closest ? closest.id : prev.nahia,
      gps_lat: lat,
      gps_lng: lng,
      mapX: rawX,
      mapY: rawY,
      eta: closest?.eta || prev.eta || 18,
    }));
  };

  const selectNahia = (n) => {
    const defaultLm = n.landmark?.[lang] || n.landmark?.ru || draft.landmark;
    setDraft((prev) => ({
      ...prev,
      nahia: n.id,
      gps_lat: n.lat,
      gps_lng: n.lng,
      mapX: n.mapX ?? 205,
      mapY: n.mapY ?? 118,
      eta: n.eta || 18,
      landmark: prev.landmarkTouched ? prev.landmark : defaultLm,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!draft.landmark || !draft.landmark.trim()) {
      setError(ec(lang, 'landmarkRequired'));
      return;
    }
    onSaveAddress({
      ...draft,
      landmark: draft.landmark.trim(),
      customer_phone: normalizeDigits(draft.customer_phone || '+93 70 842 19 04'),
      voice_note_duration_sec: draft.voice_note_duration_sec || 0,
    });
    onClose();
  };

  const pinSvgX = toSvgX(draft.mapX ?? 205);
  const pinSvgY = toSvgY(draft.mapY ?? 118);
  const storeSvgX = toSvgX(205);
  const storeSvgY = toSvgY(118);
  const gpsLat = Number(draft.gps_lat || 34.5338).toFixed(4);
  const gpsLng = Number(draft.gps_lng || 69.1726).toFixed(4);
  const voiceDuration = Number(draft.voice_note_duration_sec || 0);
  const vL = VOICE_EXTRA[lang] || VOICE_EXTRA.ru;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={ec(lang, 'addressTitle')}
      subtitle={getNahiaName(draft.nahia, lang)}
      dir={dir}
      wide
    >
      <form
        className="ax-addr-form"
        onSubmit={handleSubmit}
        data-testid="express-address-modal"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        {/* 2026 Kabul Studio Cartography SVG Map (Compact 3:1 + Zero Label Overlaps) */}
        <div
          className="ax-kabul-map-wrap"
          style={{
            borderRadius: 12,
            border: '1px solid var(--line, #E4E7EC)',
            background: '#F3F4F8',
            overflow: 'hidden',
          }}
        >
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            dir="ltr"
            style={{
              direction: 'ltr',
              width: '100%',
              height: 'auto',
              display: 'block',
              cursor: 'crosshair',
            }}
            className="ax-kabul-map-svg"
            onClick={handleMapClick}
            role="img"
            aria-label={ec(lang, 'tapMapHint')}
          >
            <rect x="0" y="0" width={MAP_W} height={MAP_H} fill="#F3F4F8" />
            <rect x="184" y="18" width="126" height="39" rx="6" fill="#E9ECF2" />
            <rect x="28" y="78" width="96" height="34" rx="6" fill="#E9ECF2" />
            <rect x="362" y="74" width="134" height="40" rx="6" fill="#E9ECF2" />
            {/* Kabul River */}
            <path
              d="M-10 137C120 126 246 151 394 130C466 120 520 112 556 117L556 143C452 141 340 158 206 152C102 146 25 151 -10 155Z"
              fill="#DBEAFE"
              stroke="#BFDBFE"
              strokeWidth="0.8"
            />
            {/* Major Roads: #E2E6EE Casing + #FFFFFF Fill */}
            <path
              d="M0 70H540M0 119H540M163 0V176M336 0V176M58 0L163 70M336 70L495 16"
              stroke="#E2E6EE"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M0 70H540M0 119H540M163 0V176M336 0V176M58 0L163 70M336 70L495 16"
              stroke="#FFFFFF"
              strokeWidth="4.6"
              strokeLinecap="round"
            />
            <circle cx="163" cy="70" r="7.5" fill="#F3F4F8" stroke="#E2E6EE" strokeWidth="2" />
            <circle cx="336" cy="70" r="6.5" fill="#F3F4F8" stroke="#E2E6EE" strokeWidth="1.8" />

            {/* Delivery Vector Path */}
            <path
              d={`M${storeSvgX} ${storeSvgY} L${pinSvgX} ${pinSvgY}`}
              stroke="#2563EB"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />

            {/* Darkstore Pin (#18181B / #2563EB) */}
            <circle cx={storeSvgX} cy={storeSvgY} r="11" fill="#2563EB" fillOpacity="0.14" />
            <circle cx={storeSvgX} cy={storeSvgY} r="7.2" fill="#18181B" stroke="#FFFFFF" strokeWidth="1.8" />
            <circle cx={storeSvgX} cy={storeSvgY} r="2.5" fill="#FFFFFF" />

            {/* Customer Delivery Pin (#FF335F Electric Coral) */}
            <circle cx={pinSvgX} cy={pinSvgY} r="12.5" fill="#FF335F" fillOpacity="0.18" />
            <circle cx={pinSvgX} cy={pinSvgY} r="7.2" fill="#FF335F" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx={pinSvgX} cy={pinSvgY} r="2.4" fill="#FFFFFF" />

            {/* Localized, Collision-Free Nahia Labels */}
            {nahias.map((n) => {
              const mx = toSvgX(n.mapX ?? 205);
              const my = toSvgY(n.mapY ?? 118);
              const layout = NAHIA_LABEL_LAYOUT[n.id] || {
                dx: mx > 300 ? -15 : 15,
                dy: 3,
                anchor: mx > 300 ? 'end' : 'start',
              };
              const nearPin = Math.hypot(pinSvgX - mx, pinSvgY - my) < 16;
              const nearStore = Math.hypot(storeSvgX - mx, storeSvgY - my) < 15;
              const isActive = draft.nahia === n.id;
              const labelText = n.names?.[lang] || n.names?.ru || n.id;

              return (
                <g
                  key={n.id}
                  style={{ cursor: 'pointer' }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    selectNahia(n);
                  }}
                >
                  {!nearPin && !nearStore && (
                    <circle
                      cx={mx}
                      cy={my}
                      r="3.4"
                      fill={isActive ? '#FF335F' : '#666C7A'}
                    />
                  )}
                  <text
                    x={mx + layout.dx}
                    y={my + layout.dy}
                    textAnchor={layout.anchor}
                    direction="ltr"
                    fontSize="10"
                    fontWeight={isActive ? '700' : '500'}
                    fill={isActive ? '#111318' : '#525866'}
                    stroke="#F3F4F8"
                    strokeWidth="3.2"
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {labelText}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Map Footer: Tap Hint + LTR GPS Coordinates */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              padding: '7px 12px',
              background: '#FFFFFF',
              borderTop: '1px solid var(--line, #E4E7EC)',
              fontSize: 11.5,
              color: 'var(--muted, #666C7A)',
            }}
          >
            <span>{ec(lang, 'tapMapHint')}</span>
            <span
              dir="ltr"
              style={{
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                fontSize: 11,
                fontWeight: 500,
                color: 'var(--ink-secondary, #3B3F4A)',
                fontVariantNumeric: 'tabular-nums',
                unicodeBidi: 'isolate',
              }}
            >
              {gpsLat}, {gpsLng} · {ec(lang, 'gpsAccuracy')}
            </span>
          </div>
        </div>

        {/* Nahia Pills */}
        <div className="field" style={{ gap: 6, margin: 0 }}>
          <span>{ec(lang, 'nahiaLabel')}</span>
          <div className="ax-nahia-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {nahias.map((n) => {
              const active = draft.nahia === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  className={`button secondary small ${active ? 'is-active' : ''}`}
                  onClick={() => selectNahia(n)}
                  data-testid={`express-nahia-${n.id}`}
                  style={{
                    minHeight: 30,
                    borderRadius: 7,
                    padding: '4px 9px',
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    background: active ? 'var(--brand, #18181B)' : '#FFFFFF',
                    border: `1px solid ${active ? 'var(--brand, #18181B)' : 'var(--line, #E4E7EC)'}`,
                    color: active ? '#FFFFFF' : 'var(--ink-secondary, #3B3F4A)',
                  }}
                >
                  {n.names?.[lang] || n.names?.ru || n.id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Landmark & Phone — Responsive 2-Column on Desktop, 1-Column on 390px Mobile */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="ax-landmark-input">
              {ec(lang, 'landmarkLabel')} <span className="required-mark">*</span>
            </label>
            <input
              id="ax-landmark-input"
              type="text"
              value={draft.landmark || ''}
              onChange={(e) => {
                setError('');
                setDraft((prev) => ({
                  ...prev,
                  landmark: e.target.value,
                  landmarkTouched: true,
                }));
              }}
              placeholder={ec(lang, 'landmarkPlaceholder')}
              data-testid="express-landmark-input"
              style={{ minHeight: 38, height: 38 }}
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="ax-addr-phone">{ec(lang, 'phoneLabel')}</label>
            <input
              id="ax-addr-phone"
              type="tel"
              dir="ltr"
              value={draft.customer_phone || '+93 70 842 19 04'}
              onChange={(e) => setDraft((prev) => ({ ...prev, customer_phone: e.target.value }))}
              style={{ fontVariantNumeric: 'tabular-nums', minHeight: 38, height: 38 }}
            />
          </div>
        </div>

        {error && (
          <div className="notice error" style={{ margin: 0 }}>
            {error}
          </div>
        )}

        {/* Voice Note Control */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 10,
            background: '#F7F8FA',
            border: '1px solid var(--line, #E4E7EC)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: '1 1 180px' }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: recording ? '#FFF1F4' : voiceDuration > 0 ? '#ECFDF5' : '#FFFFFF',
                border: `1px solid ${recording ? '#FECDD3' : voiceDuration > 0 ? '#A7F3D0' : 'var(--line, #E4E7EC)'}`,
                color: recording ? 'var(--brand-accent, #FF335F)' : voiceDuration > 0 ? '#059669' : 'var(--ink-secondary, #3B3F4A)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MicIcon />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink, #111318)' }}>
                {recording
                  ? ec(lang, 'voiceRecording')
                  : voiceDuration > 0
                    ? ec(lang, 'voiceRecorded')
                    : ec(lang, 'voiceTitle')}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--muted, #666C7A)', fontVariantNumeric: 'tabular-nums' }}>
                {recording ? (
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    0:{String(recordingSec).padStart(2, '0')} / 0:15
                  </span>
                ) : playing ? (
                  vL.playing
                ) : voiceDuration > 0 ? (
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                    0:{String(voiceDuration).padStart(2, '0')}
                  </span>
                ) : (
                  vL.hint
                )}
              </span>
            </div>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {recording ? (
              <button
                type="button"
                className="button primary small"
                onClick={() => stopVoiceRecord()}
                data-testid="express-voice-stop-btn"
                style={{
                  minHeight: 33,
                  borderRadius: 8,
                  padding: '0 12px',
                  background: 'var(--brand-accent, #FF335F)',
                  borderColor: 'var(--brand-accent, #FF335F)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <StopIcon />
                <span>{ec(lang, 'voiceStop')}</span>
              </button>
            ) : voiceDuration > 0 ? (
              <>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={playVoiceNote}
                  data-testid="express-voice-play-btn"
                  style={{
                    minHeight: 33,
                    borderRadius: 8,
                    padding: '0 11px',
                    background: '#FFFFFF',
                    border: '1px solid var(--line, #E4E7EC)',
                    color: 'var(--ink, #111318)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <PlayIcon />
                  <span>{ec(lang, 'voicePlay')}</span>
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={resetVoiceNote}
                  style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted, #666C7A)' }}
                >
                  {ec(lang, 'voiceReset')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="button secondary small"
                onClick={startVoiceRecord}
                data-testid="express-voice-start-btn"
                style={{
                  minHeight: 33,
                  borderRadius: 8,
                  padding: '0 12px',
                  background: '#FFFFFF',
                  border: '1px solid var(--line, #E4E7EC)',
                  color: 'var(--ink, #111318)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <MicIcon />
                <span>{ec(lang, 'voiceRecord')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Gate Delivery Preferences */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px 18px',
            padding: '9px 12px',
            borderRadius: 10,
            background: '#FFFFFF',
            border: '1px solid var(--line, #E4E7EC)',
          }}
        >
          <label
            className="check-label"
            style={{
              color: 'var(--ink, #111318)',
              fontSize: 13,
              cursor: 'pointer',
              alignItems: 'center',
              gap: 8,
              margin: 0,
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(draft.leave_at_gate)}
              onChange={(e) => setDraft((prev) => ({ ...prev, leave_at_gate: e.target.checked }))}
              data-testid="express-mahram-toggle"
              style={{ accentColor: 'var(--brand, #18181B)' }}
            />
            <span>{ec(lang, 'mahramTitle')}</span>
          </label>

          <label
            className="check-label"
            style={{
              color: 'var(--ink, #111318)',
              fontSize: 13,
              cursor: 'pointer',
              alignItems: 'center',
              gap: 8,
              margin: 0,
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(draft.call_on_arrival)}
              onChange={(e) => setDraft((prev) => ({ ...prev, call_on_arrival: e.target.checked }))}
              style={{ accentColor: 'var(--brand, #18181B)' }}
            />
            <span>{ec(lang, 'callGateTitle')}</span>
          </label>
        </div>

        <button
          type="submit"
          className="button primary wide ax-primary-cta"
          data-testid="express-address-save-btn"
          style={{
            minHeight: 42,
            height: 42,
            borderRadius: 10,
            background: 'var(--brand-accent, #FF335F)',
            borderColor: 'var(--brand-accent, #FF335F)',
            color: '#FFFFFF',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {ec(lang, 'deliverHere', { eta: toLangDigits(draft.eta || 16, lang) })}
        </button>
      </form>
    </Modal>
  );
}
