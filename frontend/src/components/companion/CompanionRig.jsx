import React from 'react';
import { motion } from 'framer-motion';
import { getCompanionConfig } from './companions.js';

const SIZE_MAP = {
  sm: 72,
  md: 96,
  lg: 124,
};

/**
 * Single modular SVG companion rig driven by config objects and shared state machine:
 * state: 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrating' | 'concerned'
 */
export function CompanionRig({
  settings = {},
  state = 'idle',
  lookOffset = { x: 0, y: 0 },
  streakCount = 0,
  reduceMotion = false,
  sizeOverride = null,
}) {
  const config = getCompanionConfig(settings.companionId);
  const pixelSize = sizeOverride || SIZE_MAP[settings.size || 'md'] || 96;
  const bodyColor = settings.bodyColor || config.defaultColor;
  const hueRotate = typeof settings.hue === 'number' ? settings.hue - 255 : 0;
  const eyeStyle = settings.eyeStyle || 'round';
  const accessories = Array.isArray(settings.accessories) ? settings.accessories : [];

  const px = Math.max(-3.5, Math.min(3.5, lookOffset.x || 0));
  const py = Math.max(-3.5, Math.min(3.5, lookOffset.y || 0));

  const bodyAnim = reduceMotion
    ? {}
    : state === 'celebrating'
    ? { y: [0, -10, 0], rotate: [0, -5, 5, 0] }
    : state === 'thinking'
    ? { rotate: [-2, 2, -2] }
    : state === 'listening'
    ? { scale: [1, 1.04, 1] }
    : state === 'concerned'
    ? { y: [0, 2, 0] }
    : { y: [0, -4, 0] };

  const bodyTransition = reduceMotion
    ? { duration: 0 }
    : {
        duration: state === 'celebrating' ? 0.7 : 2.6,
        repeat: Infinity,
        ease: 'easeInOut',
      };

  // Sprout the Plant grows extra leaves / flower with streak
  const plantStage = streakCount >= 7 ? 3 : streakCount >= 3 ? 2 : 1;

  return (
    <motion.div
      animate={bodyAnim}
      transition={bodyTransition}
      style={{
        width: pixelSize,
        height: pixelSize,
        filter: settings.hue !== undefined && !settings.bodyColor ? `hue-rotate(${hueRotate}deg)` : undefined,
      }}
      className="relative select-none flex items-center justify-center"
    >
      {/* Listening Halo */}
      {state === 'listening' && !reduceMotion && (
        <motion.span
          animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
          className="absolute inset-1 rounded-full border-4 border-secondary pointer-events-none"
        />
      )}

      <svg
        viewBox="0 0 160 160"
        className="w-full h-full overflow-visible drop-shadow-md"
        aria-label={`${settings.customName || config.defaultName} companion`}
      >
        {/* Optional Cape behind body */}
        {accessories.includes('cape') && (
          <path d="M40 76 L22 142 Q80 152 138 142 L120 76 Z" fill="#FF6B8B" opacity="0.9" />
        )}

        {/* Wings / Tail / Arms */}
        {config.wingStyle === 'feathers' && (
          <>
            <ellipse cx="32" cy="96" rx="14" ry="24" transform="rotate(14 32 96)" fill={bodyColor} opacity="0.85" />
            <ellipse cx="128" cy="96" rx="14" ry="24" transform="rotate(-14 128 96)" fill={bodyColor} opacity="0.85" />
          </>
        )}
        {config.wingStyle === 'arms' && (
          <>
            <rect x="20" y="84" width="16" height="32" rx="8" fill={config.accentColor} stroke={bodyColor} strokeWidth="3" />
            <rect x="124" y="84" width="16" height="32" rx="8" fill={config.accentColor} stroke={bodyColor} strokeWidth="3" />
          </>
        )}
        {config.wingStyle === 'flippers' && (
          <>
            <ellipse cx="30" cy="98" rx="12" ry="26" transform="rotate(20 30 98)" fill={bodyColor} />
            <ellipse cx="130" cy="98" rx="12" ry="26" transform="rotate(-20 130 98)" fill={bodyColor} />
          </>
        )}
        {config.wingStyle === 'dragon_wings' && (
          <>
            <path d="M42 84 L12 58 L24 98 Z" fill={config.accentColor} />
            <path d="M118 84 L148 58 L136 98 Z" fill={config.accentColor} />
          </>
        )}
        {config.wingStyle === 'tail_fluff' && (
          <path d="M114 116 Q152 96 144 68 Q128 84 116 100 Z" fill={bodyColor} />
        )}

        {/* Ears / Antenna / Leaves */}
        {config.earStyle === 'owl_tufts' && (
          <>
            <polygon points="44,44 36,22 58,34" fill={bodyColor} />
            <polygon points="116,44 124,22 102,34" fill={bodyColor} />
          </>
        )}
        {config.earStyle === 'antenna' && (
          <>
            <line x1="80" y1="36" x2="80" y2="16" stroke={bodyColor} strokeWidth="5" strokeLinecap="round" />
            <circle cx="80" cy="14" r="7" fill={config.accentColor} />
          </>
        )}
        {config.earStyle === 'cat_ears' && (
          <>
            <polygon points="40,56 36,22 66,42" fill={bodyColor} />
            <polygon points="120,56 124,22 94,42" fill={bodyColor} />
            <polygon points="44,50 42,30 60,42" fill={config.accentColor} />
            <polygon points="116,50 118,30 100,42" fill={config.accentColor} />
          </>
        )}
        {config.earStyle === 'round_ears' && (
          <>
            <circle cx="44" cy="40" r="16" fill="#1E293B" />
            <circle cx="116" cy="40" r="16" fill="#1E293B" />
          </>
        )}
        {config.earStyle === 'fox_ears' && (
          <>
            <polygon points="40,58 30,18 68,42" fill={bodyColor} />
            <polygon points="120,58 130,18 92,42" fill={bodyColor} />
          </>
        )}
        {config.earStyle === 'bunny_ears' && (
          <>
            <ellipse cx="58" cy="28" rx="11" ry="26" transform="rotate(-10 58 28)" fill={bodyColor} />
            <ellipse cx="102" cy="28" rx="11" ry="26" transform="rotate(10 102 28)" fill={bodyColor} />
            <ellipse cx="58" cy="28" rx="5" ry="18" transform="rotate(-10 58 28)" fill={config.accentColor} />
            <ellipse cx="102" cy="28" rx="5" ry="18" transform="rotate(10 102 28)" fill={config.accentColor} />
          </>
        )}
        {config.earStyle === 'dragon_horns' && (
          <>
            <path d="M52 44 Q42 18 58 24 Z" fill={config.accentColor} />
            <path d="M108 44 Q118 18 102 24 Z" fill={config.accentColor} />
          </>
        )}
        {config.earStyle === 'sprout_leaves' && (
          <g>
            <line x1="80" y1="46" x2="80" y2={plantStage >= 2 ? 16 : 26} stroke="#059669" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="66" cy="24" rx="14" ry="8" transform="rotate(-24 66 24)" fill="#34D399" />
            <ellipse cx="94" cy="24" rx="14" ry="8" transform="rotate(24 94 24)" fill="#10B981" />
            {plantStage >= 2 && (
              <ellipse cx="62" cy="36" rx="11" ry="6" transform="rotate(-15 62 36)" fill="#6EE7B7" />
            )}
            {plantStage >= 3 && (
              <circle cx="80" cy="14" r="8" fill="#FFC83D" />
            )}
          </g>
        )}

        {/* Main Body Shape */}
        {config.bodyShape === 'rounded_box' ? (
          <rect x="36" y="36" width="88" height="96" rx="26" fill={bodyColor} />
        ) : config.bodyShape === 'cloud' ? (
          <g fill={bodyColor}>
            <circle cx="56" cy="84" r="32" />
            <circle cx="104" cy="84" r="32" />
            <circle cx="80" cy="64" r="36" />
            <rect x="44" y="82" width="72" height="36" rx="18" />
          </g>
        ) : config.bodyShape === 'pot_plant' ? (
          <g>
            <circle cx="80" cy="82" r="40" fill={bodyColor} />
            <path d="M48 104 L112 104 L104 138 L56 138 Z" fill="#F59E0B" />
            <rect x="44" y="98" width="72" height="12" rx="6" fill="#D97706" />
          </g>
        ) : config.bodyShape === 'panda' ? (
          <g>
            <ellipse cx="80" cy="88" rx="46" ry="48" fill="#FFFFFF" stroke="#1E293B" strokeWidth="4" />
            <ellipse cx="80" cy="118" rx="34" ry="18" fill={bodyColor} opacity="0.25" />
          </g>
        ) : (
          <ellipse cx="80" cy="88" rx="46" ry="48" fill={bodyColor} />
        )}

        {/* Belly / Face Patch */}
        {config.bodyShape !== 'cloud' && config.bodyShape !== 'pot_plant' && config.bodyShape !== 'panda' && (
          <ellipse
            cx="80"
            cy="104"
            rx="28"
            ry="24"
            fill={config.bodyShape === 'rounded_box' ? '#1E293B' : config.accentColor}
            opacity={config.bodyShape === 'rounded_box' ? 0.2 : 0.78}
          />
        )}

        {/* Panda eye patches */}
        {config.faceFeature === 'panda_patches' && (
          <>
            <ellipse cx="62" cy="74" rx="13" ry="11" transform="rotate(-15 62 74)" fill="#1E293B" />
            <ellipse cx="98" cy="74" rx="13" ry="11" transform="rotate(15 98 74)" fill="#1E293B" />
          </>
        )}

        {/* Eyes (follow cursor + eyeStyle + state) */}
        {[62, 98].map((cx, i) => {
          if (eyeStyle === 'happy' || state === 'celebrating') {
            return (
              <path
                key={i}
                d={`M${cx - 8} 75 Q${cx} 65 ${cx + 8} 75`}
                fill="none"
                stroke="#1E1B3A"
                strokeWidth="4"
                strokeLinecap="round"
              />
            );
          }
          if (eyeStyle === 'sleepy') {
            return (
              <path
                key={i}
                d={`M${cx - 8} 74 Q${cx} 80 ${cx + 8} 74`}
                fill="none"
                stroke="#1E1B3A"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            );
          }
          return (
            <g key={i}>
              <circle cx={cx} cy="74" r="10.5" fill="#FFFFFF" />
              <circle cx={cx + px} cy={74 + py} r="5.5" fill="#1E1B3A" />
              <circle cx={cx + px + 2} cy={72 + py} r="2" fill="#FFFFFF" />
              {eyeStyle === 'sparkle' && (
                <circle cx={cx + px - 2} cy={76 + py} r="1.2" fill="#FFC83D" />
              )}
            </g>
          );
        })}

        {/* Concerned Eyebrows */}
        {state === 'concerned' && (
          <>
            <line x1="52" y1="60" x2="68" y2="57" stroke="#1E1B3A" strokeWidth="3" strokeLinecap="round" />
            <line x1="108" y1="60" x2="92" y2="57" stroke="#1E1B3A" strokeWidth="3" strokeLinecap="round" />
          </>
        )}

        {/* Beak / Whiskers / Mouth */}
        {config.faceFeature === 'beak' ? (
          <polygon points="74,84 86,84 80,93" fill="#F59E0B" />
        ) : (
          <path
            d={
              state === 'speaking'
                ? 'M72 88 Q80 98 88 88 Z'
                : state === 'concerned'
                ? 'M72 92 Q80 86 88 92'
                : 'M71 87 Q80 95 89 87'
            }
            fill={state === 'speaking' ? '#FF6B8B' : 'none'}
            stroke="#1E1B3A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}

        {config.faceFeature === 'whiskers' && (
          <g stroke="#1E1B3A" strokeWidth="2" opacity="0.6">
            <line x1="34" y1="84" x2="50" y2="86" />
            <line x1="34" y1="92" x2="50" y2="91" />
            <line x1="126" y1="84" x2="110" y2="86" />
            <line x1="126" y1="92" x2="110" y2="91" />
          </g>
        )}

        {/* Cheeks */}
        <circle cx="48" cy="86" r="5" fill="#FF6B8B" opacity="0.45" />
        <circle cx="112" cy="86" r="5" fill="#FF6B8B" opacity="0.45" />

        {/* Accessories */}
        {accessories.includes('glasses') && (
          <g stroke="#1E1B3A" strokeWidth="3" fill="rgba(255,255,255,0.2)">
            <circle cx="62" cy="74" r="13" />
            <circle cx="98" cy="74" r="13" />
            <line x1="75" y1="74" x2="85" y2="74" />
          </g>
        )}
        {accessories.includes('scarf') && (
          <g>
            <rect x="44" y="102" width="72" height="14" rx="7" fill="#FF6B8B" />
            <rect x="88" y="108" width="16" height="24" rx="6" fill="#F43F5E" />
          </g>
        )}
        {accessories.includes('bow') && (
          <g transform="translate(80,45)">
            <polygon points="0,0 -14,-8 -14,8" fill="#FF6B8B" />
            <polygon points="0,0 14,-8 14,8" fill="#FF6B8B" />
            <circle cx="0" cy="0" r="4" fill="#FFC83D" />
          </g>
        )}
        {accessories.includes('hat') && (
          <g>
            <ellipse cx="80" cy="40" rx="36" ry="8" fill="#F59E0B" />
            <path d="M56 40 Q80 12 104 40 Z" fill="#D97706" />
          </g>
        )}
        {accessories.includes('doctors_cap') && (
          <g>
            <rect x="56" y="24" width="48" height="20" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
            <rect x="77" y="28" width="6" height="12" fill="#EF4444" />
            <rect x="74" y="31" width="12" height="6" fill="#EF4444" />
          </g>
        )}
        {accessories.includes('headphones') && (
          <g>
            <path d="M36 74 A44 44 0 0 1 124 74" fill="none" stroke="#1E1B3A" strokeWidth="6" />
            <rect x="28" y="64" width="12" height="24" rx="6" fill="#7C5CFC" />
            <rect x="120" y="64" width="12" height="24" rx="6" fill="#7C5CFC" />
          </g>
        )}

        {/* Thinking Bubbles */}
        {state === 'thinking' && (
          <g fill="#7C5CFC" opacity="0.85">
            <circle cx="130" cy="36" r="4" />
            <circle cx="140" cy="24" r="6" />
          </g>
        )}
      </svg>
    </motion.div>
  );
}
