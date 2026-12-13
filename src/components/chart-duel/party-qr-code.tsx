import { useMemo } from 'react';
import { View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Path, Rect } from 'react-native-svg';

interface PartyQrCodeProps {
  value: string;
  size?: number;
  quietZoneModules?: number;
}

/**
 * Pure SVG QR Code component using `qrcode` matrix encoding + `react-native-svg`.
 * Works identically across web & mobile with zero external image requests and full CSP compliance.
 */
export function PartyQrCode({
  value,
  size = 200,
  quietZoneModules = 3,
}: PartyQrCodeProps) {
  const { viewBoxSize, pathData } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const offset = quietZoneModules;
    const total = count + quietZoneModules * 2;

    const segments: string[] = [];
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (data[row * count + col]) {
          segments.push(`M${col + offset},${row + offset}h1v1h-1z`);
        }
      }
    }

    return {
      viewBoxSize: total,
      pathData: segments.join(''),
    };
  }, [quietZoneModules, value]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Party invite QR code"
      style={{ width: size, height: size }}
      className="overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl">
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
        <Rect x={0} y={0} width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        <Path d={pathData} fill="#090D16" />
      </Svg>
    </View>
  );
}
