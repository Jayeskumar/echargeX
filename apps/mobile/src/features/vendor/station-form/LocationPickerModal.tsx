import { DEFAULT_CENTER, type GeoPoint } from '@echargex/shared';
import { Camera, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, IconButton, Text } from '@/components/ui';
import { env } from '@/config/env';
import { useLocationStore } from '@/stores/location';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

export interface LocationPickerModalProps {
  visible: boolean;
  initial: GeoPoint | null;
  onClose: () => void;
  onConfirm: (point: GeoPoint) => void;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Full-screen map with a fixed centre pin: pan the map under the pin, then confirm. */
export function LocationPickerModal({ visible, initial, onClose, onConfirm }: LocationPickerModalProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraRef>(null);
  const effectiveCenter = useLocationStore((s) => s.effectiveCenter);
  const requestAndLocate = useLocationStore((s) => s.requestAndLocate);
  const start = initial ?? effectiveCenter ?? DEFAULT_CENTER;
  const [center, setCenter] = useState<GeoPoint>(start);
  const [moving, setMoving] = useState(false);

  const locateMe = async () => {
    const p = await requestAndLocate();
    if (!p) {
      toast.warning(tr('form.location.locationUnavailable'));
      return;
    }
    cameraRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 16, duration: 600 });
    setCenter(p);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: t.colors.background }}>
        {visible ? (
          <Map
            style={{ flex: 1 }}
            mapStyle={t.isDark ? env.mapStyleUrlDark : env.mapStyleUrl}
            logo={false}
            attribution
            attributionPosition={{ bottom: 8, left: 8 }}
            compass={false}
            touchPitch={false}
            onRegionIsChanging={() => setMoving(true)}
            onRegionDidChange={(e) => {
              const [lng, lat] = e.nativeEvent.center;
              setCenter({ lat: round6(lat), lng: round6(lng) });
              setMoving(false);
            }}
            accessibilityLabel={tr('form.location.mapA11y')}
          >
            <Camera ref={cameraRef} initialViewState={{ center: [start.lng, start.lat], zoom: initial ? 16 : 12 }} />
          </Map>
        ) : null}

        {/* Fixed centre pin (tip of the marker sits on the map centre). */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ alignItems: 'center', transform: [{ translateY: moving ? -26 : -20 }] }}>
            <Icon name="map-marker" size={48} color="primary" />
          </View>
        </View>

        <View style={{ position: 'absolute', top: insets.top + t.spacing.sm, left: t.spacing.lg, right: t.spacing.lg, flexDirection: 'row', gap: t.spacing.sm }}>
          <IconButton icon="close" variant="surface" accessibilityLabel={tr('form.location.closeMap')} onPress={onClose} />
          <View style={{ flex: 1, backgroundColor: t.colors.surface, borderRadius: t.radii.md, padding: t.spacing.md, ...t.elevation(2) }}>
            <Text variant="captionStrong">{tr('form.location.mapHint')}</Text>
          </View>
          <IconButton icon="crosshairs-gps" variant="surface" accessibilityLabel={tr('form.location.useMyLocation')} onPress={locateMe} />
        </View>

        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            padding: t.spacing.lg,
            paddingBottom: Math.max(insets.bottom, t.spacing.lg),
            backgroundColor: t.colors.surface,
            borderTopLeftRadius: t.radii.xl,
            borderTopRightRadius: t.radii.xl,
            gap: t.spacing.md,
            ...t.elevation(3),
          }}
        >
          <Text variant="mono" color="textMuted" align="center" accessibilityLabel={tr('form.location.coordsA11y', { lat: center.lat, lng: center.lng })}>
            {center.lat.toFixed(6)}, {center.lng.toFixed(6)}
          </Text>
          <Button title={tr('form.location.confirm')} leftIcon="map-marker-check" onPress={() => onConfirm(center)} disabled={moving} />
        </View>
      </View>
    </Modal>
  );
}
