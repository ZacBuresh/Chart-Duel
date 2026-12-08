import { View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import type { DuelOutcome } from '../../../services/storage';

interface VsBoltBadgeProps {
  revealed: boolean;
  outcome: DuelOutcome | null;
  accessibilityLabel: string;
  size?: number;
}

const BOLT_PATH = 'M 50 7 L 44 37 L 56 37 L 34 77 L 40 43 L 28 43 Z';
const BOLT_HIGHLIGHT_PATH = 'M 48 13 L 42.5 38.5 L 51 38.5 L 36.5 68 L 41.5 41.5 L 33 41.5 Z';

export function VsBoltBadge({
  revealed,
  outcome,
  accessibilityLabel,
  size = 78,
}: VsBoltBadgeProps) {
  const isCorrect = revealed && outcome === 'correct';
  const isWrong = revealed && outcome !== 'correct';

  const ringStart = isCorrect ? '#6EE7B7' : isWrong ? '#FDA4AF' : '#4ADE80';
  const ringMid = isCorrect ? '#22C55E' : isWrong ? '#F43F5E' : '#34D399';
  const ringEnd = isCorrect ? '#10B981' : isWrong ? '#E11D48' : '#10B981';

  const shadowColor = isCorrect ? '#10B981' : isWrong ? '#F43F5E' : '#22C55E';

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      className="items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        shadowColor,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: Math.round(size * 0.16),
        elevation: 10,
      }}>
      <Svg width={size} height={size} viewBox="0 0 84 84">
        <Defs>
          <ClipPath id="cdDiscClip">
            <Circle cx="42" cy="42" r="33.5" />
          </ClipPath>

          <LinearGradient id="vsRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={ringStart} />
            <Stop offset="50%" stopColor={ringMid} />
            <Stop offset="100%" stopColor={ringEnd} />
          </LinearGradient>

          {/* App Icon emerald green CD base */}
          <LinearGradient id="cdBaseGrad" x1="15%" y1="10%" x2="85%" y2="90%">
            <Stop offset="0%" stopColor="#16C474" />
            <Stop offset="35%" stopColor="#059669" />
            <Stop offset="70%" stopColor="#047857" />
            <Stop offset="100%" stopColor="#10B981" />
          </LinearGradient>

          {/* Iridescent holographic CD reflection sweeping diagonally like assets/images/icon.png */}
          <LinearGradient id="cdHoloTopRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.85" />
            <Stop offset="38%" stopColor="#A7F3D0" stopOpacity="0.95" />
            <Stop offset="68%" stopColor="#818CF8" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#34D399" stopOpacity="0.1" />
          </LinearGradient>

          <LinearGradient id="cdHoloBottomLeft" x1="100%" y1="100%" x2="0%" y2="0%">
            <Stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.85" />
            <Stop offset="38%" stopColor="#A7F3D0" stopOpacity="0.95" />
            <Stop offset="68%" stopColor="#818CF8" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#34D399" stopOpacity="0.1" />
          </LinearGradient>

          {/* Outcome overlays for revealed state */}
          <RadialGradient id="vsCorrectOverlay" cx="50%" cy="45%" r="58%">
            <Stop offset="0%" stopColor="#064E3B" stopOpacity="0.82" />
            <Stop offset="100%" stopColor="#022C22" stopOpacity="0.9" />
          </RadialGradient>

          <RadialGradient id="vsWrongOverlay" cx="50%" cy="45%" r="58%">
            <Stop offset="0%" stopColor="#4C0519" stopOpacity="0.86" />
            <Stop offset="100%" stopColor="#1F0510" stopOpacity="0.94" />
          </RadialGradient>

          <LinearGradient id="vsBoltGrad" x1="25%" y1="0%" x2="75%" y2="100%">
            <Stop offset="0%" stopColor="#FEF9C3" />
            <Stop offset="45%" stopColor="#FACC15" />
            <Stop offset="100%" stopColor="#F97316" />
          </LinearGradient>

          <LinearGradient id="vsLetterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="100%" stopColor="#E2E8F0" />
          </LinearGradient>
        </Defs>

        {/* Outer dark cutout ring to separate cleanly from both track cards */}
        <Circle cx="42" cy="42" r="40" fill="#090D16" />

        {/* Subtle outer electric halo */}
        <Circle
          cx="42"
          cy="42"
          r="36.5"
          fill="none"
          stroke="url(#vsRingGrad)"
          strokeWidth="2"
          strokeOpacity="0.45"
        />

        {/* Green CD Disc Background matching the App Icon */}
        <G clipPath="url(#cdDiscClip)">
          {/* Base emerald disc */}
          <Circle cx="42" cy="42" r="33.5" fill="url(#cdBaseGrad)" />

          {/* Diagonal holographic sheen wedges (top-right and bottom-left) */}
          <Path d="M 42 42 L 59 6 L 80 35 Z" fill="url(#cdHoloTopRight)" />
          <Path d="M 42 42 L 25 78 L 4 49 Z" fill="url(#cdHoloBottomLeft)" />

          {/* Secondary bright specular cyan-mint streaks */}
          <Path d="M 42 42 L 62 9 L 69 16 Z" fill="#A7F3D0" opacity={0.55} />
          <Path d="M 42 42 L 22 75 L 15 68 Z" fill="#A7F3D0" opacity={0.55} />

          {/* Concentric CD groove rings */}
          <Circle
            cx="42"
            cy="42"
            r="30.5"
            fill="none"
            stroke="#6EE7B7"
            strokeOpacity="0.35"
            strokeWidth="0.9"
          />
          <Circle
            cx="42"
            cy="42"
            r="27.5"
            fill="none"
            stroke="#064E3B"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          <Circle
            cx="42"
            cy="42"
            r="24.5"
            fill="none"
            stroke="#6EE7B7"
            strokeOpacity="0.22"
            strokeWidth="0.8"
          />

          {/* Inner CD hub rings & dark navy center spindle hole */}
          <Circle cx="42" cy="42" r="14.5" fill="#065F46" fillOpacity="0.88" />
          <Circle
            cx="42"
            cy="42"
            r="11"
            fill="#064E3B"
            stroke="#34D399"
            strokeOpacity="0.7"
            strokeWidth="1"
          />
          <Circle
            cx="42"
            cy="42"
            r="6.2"
            fill="#0F172A"
            stroke="#4ADE80"
            strokeWidth="1.4"
          />

          {/* Subtle dark vignette/scrim so VS & Lightning Bolt pop with high contrast */}
          {!revealed ? (
            <Circle cx="42" cy="42" r="33.5" fill="#090D16" fillOpacity="0.22" />
          ) : (
            <Circle
              cx="42"
              cy="42"
              r="33.5"
              fill={isCorrect ? 'url(#vsCorrectOverlay)' : 'url(#vsWrongOverlay)'}
            />
          )}
        </G>

        {/* Crisp outer metallic CD rim */}
        <Circle
          cx="42"
          cy="42"
          r="33.5"
          fill="none"
          stroke="url(#vsRingGrad)"
          strokeWidth="2.5"
        />

        {!revealed ? (
          <G>
            {/* Electric bolt soft aura */}
            <Path
              d={BOLT_PATH}
              fill="#FACC15"
              opacity={0.32}
              stroke="#FACC15"
              strokeWidth="4"
              strokeLinejoin="round"
            />

            {/* Main lightning bolt */}
            <Path
              d={BOLT_PATH}
              fill="url(#vsBoltGrad)"
              stroke="#090D16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />

            {/* Inner white-hot highlight */}
            <Path d={BOLT_HIGHLIGHT_PATH} fill="#FEFCE8" opacity={0.6} />

            {/* Stylized diagonal "V" and "S" straddling the bolt (exact same arrangement & typeface) */}
            <SvgText
              x="26.5"
              y="47"
              textAnchor="middle"
              fontSize="24"
              fontWeight="900"
              fontStyle="italic"
              fill="#090D16"
              stroke="#090D16"
              strokeWidth="5.5"
              strokeLinejoin="round">
              V
            </SvgText>
            <SvgText
              x="26.5"
              y="47"
              textAnchor="middle"
              fontSize="24"
              fontWeight="900"
              fontStyle="italic"
              fill="url(#vsLetterGrad)">
              V
            </SvgText>

            <SvgText
              x="57"
              y="54.5"
              textAnchor="middle"
              fontSize="24"
              fontWeight="900"
              fontStyle="italic"
              fill="#090D16"
              stroke="#090D16"
              strokeWidth="5.5"
              strokeLinejoin="round">
              S
            </SvgText>
            <SvgText
              x="57"
              y="54.5"
              textAnchor="middle"
              fontSize="24"
              fontWeight="900"
              fontStyle="italic"
              fill="url(#vsLetterGrad)">
              S
            </SvgText>
          </G>
        ) : (
          <G>
            {/* Subtle background bolt motif in outcome tint */}
            <Path
              d={BOLT_PATH}
              fill={isCorrect ? '#34D399' : '#FB7185'}
              opacity={0.18}
            />

            {isCorrect ? (
              <Path
                d="M 28 43 L 38 53 L 57 32"
                fill="none"
                stroke="#34D399"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <G
                stroke="#FB7185"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeLinejoin="round">
                <Path d="M 31 31 L 53 53" />
                <Path d="M 53 31 L 31 53" />
              </G>
            )}
          </G>
        )}
      </Svg>
    </View>
  );
}
