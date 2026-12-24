import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resolvePhoto } from '@/assets/images';
import { Badge, Button, Icon, IconButton, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { MAX_STATION_PHOTOS, SAMPLE_STATION_PHOTOS } from '../constants';

/** Pure helpers (exported for tests). */
export function movePhoto(list: string[], from: number, to: number): string[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export function addPhotos(list: string[], uris: string[], max = MAX_STATION_PHOTOS): string[] {
  const next = [...list];
  for (const u of uris) {
    if (next.length >= max) break;
    if (!next.includes(u)) next.push(u);
  }
  return next;
}

type Tr = (key: string) => string;

async function ensureCameraPermission(tr: Tr): Promise<boolean> {
  let perm = await ImagePicker.getCameraPermissionsAsync();
  if (perm.granted) return true;
  if (perm.canAskAgain) {
    const proceed = await new Promise<boolean>((resolve) =>
      Alert.alert(tr('form.photos.cameraRationaleTitle'), tr('form.photos.cameraRationale'), [
        { text: tr('form.photos.notNow'), style: 'cancel', onPress: () => resolve(false) },
        { text: tr('form.photos.continue'), onPress: () => resolve(true) },
      ]),
    );
    if (!proceed) return false;
    perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.granted) return true;
  }
  Alert.alert(tr('form.photos.cameraDeniedTitle'), tr('form.photos.cameraDenied'), [
    { text: tr('form.photos.notNow'), style: 'cancel' },
    { text: tr('form.photos.openSettings'), onPress: () => Linking.openSettings().catch(() => undefined) },
  ]);
  return false;
}

export function PhotoPicker({ value, onChange, error }: { value: string[]; onChange: (photos: string[]) => void; error?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const insets = useSafeAreaInsets();
  const [samplesOpen, setSamplesOpen] = useState(false);
  const remaining = MAX_STATION_PHOTOS - value.length;
  const full = remaining <= 0;

  const fromLibrary = async () => {
    try {
      // The system photo picker needs no runtime permission on Android 13+ / iOS 14+.
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.7,
        exif: false,
      });
      if (!res.canceled) onChange(addPhotos(value, res.assets.map((a) => a.uri)));
    } catch (e) {
      logger.error('vendor', 'Image library failed', e);
      toast.error(tr('form.photos.pickFailed'));
    }
  };

  const fromCamera = async () => {
    try {
      if (!(await ensureCameraPermission(tr))) return;
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, exif: false });
      if (!res.canceled) onChange(addPhotos(value, res.assets.map((a) => a.uri)));
    } catch (e) {
      logger.error('vendor', 'Camera failed', e);
      toast.error(tr('form.photos.pickFailed'));
    }
  };

  const remove = (i: number) => {
    haptics.light();
    onChange(value.filter((_, idx) => idx !== i));
  };

  return (
    <View style={{ gap: t.spacing.md }}>
      {value.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.sm }}>
          {value.map((uri, i) => (
            <View key={uri} testID={`photo-${i}`} style={{ width: 132, gap: t.spacing.xs }}>
              <View style={{ width: 132, height: 99, borderRadius: t.radii.md, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt }}>
                <Image source={resolvePhoto(uri)} style={{ width: 132, height: 99 }} contentFit="cover" accessibilityLabel={tr('form.photos.photoA11y', { n: i + 1 })} />
                {i === 0 ? <Badge label={tr('form.photos.cover')} tone="brand" size="sm" style={{ position: 'absolute', top: 6, left: 6 }} /> : null}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <IconButton
                  icon="chevron-left"
                  size={18}
                  disabled={i === 0}
                  accessibilityLabel={tr('form.photos.moveLeftA11y', { n: i + 1 })}
                  onPress={() => onChange(movePhoto(value, i, i - 1))}
                />
                <IconButton icon="close" size={18} color={t.colors.danger} accessibilityLabel={tr('form.photos.removeA11y', { n: i + 1 })} onPress={() => remove(i)} />
                <IconButton
                  icon="chevron-right"
                  size={18}
                  disabled={i === value.length - 1}
                  accessibilityLabel={tr('form.photos.moveRightA11y', { n: i + 1 })}
                  onPress={() => onChange(movePhoto(value, i, i + 1))}
                />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center', padding: t.spacing.lg, borderRadius: t.radii.md, borderWidth: 1, borderStyle: 'dashed', borderColor: t.colors.borderStrong, gap: t.spacing.xs }}>
          <Icon name="image-multiple-outline" size={32} color="textSubtle" />
          <Text variant="callout" color="textMuted" align="center">
            {tr('form.photos.empty')}
          </Text>
        </View>
      )}
      <Text variant="caption" color={error ? 'danger' : 'textMuted'}>
        {error ?? tr('form.photos.count', { count: value.length, max: MAX_STATION_PHOTOS })}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        <Button size="sm" variant="outline" leftIcon="image-plus" title={tr('form.photos.library')} onPress={fromLibrary} disabled={full} />
        <Button size="sm" variant="outline" leftIcon="camera-outline" title={tr('form.photos.camera')} onPress={fromCamera} disabled={full} />
        <Button size="sm" variant="ghost" leftIcon="image-filter-hdr" title={tr('form.photos.sample')} onPress={() => setSamplesOpen(true)} disabled={full} testID="photos-sample" />
      </View>

      <Modal visible={samplesOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSamplesOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.colors.background, paddingTop: t.spacing.lg, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md }}>
            <Text variant="h3" style={{ flex: 1 }} accessibilityRole="header">
              {tr('form.photos.sampleTitle')}
            </Text>
            <IconButton icon="close" accessibilityLabel={tr('form.photos.closeSamples')} onPress={() => setSamplesOpen(false)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: t.layout.screenPadding, flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            {SAMPLE_STATION_PHOTOS.map((ref, i) => {
              const selected = value.includes(ref);
              return (
                <Pressable
                  key={ref}
                  testID={`sample-${i}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: selected || full }}
                  accessibilityLabel={tr('form.photos.sampleA11y', { n: i + 1 })}
                  disabled={selected || full}
                  onPress={() => {
                    haptics.selection();
                    onChange(addPhotos(value, [ref]));
                    setSamplesOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexBasis: '48%',
                    flexGrow: 1,
                    aspectRatio: 4 / 3,
                    borderRadius: t.radii.md,
                    overflow: 'hidden',
                    opacity: selected ? 0.4 : pressed ? 0.85 : 1,
                    borderWidth: selected ? 2 : 0,
                    borderColor: t.colors.primary,
                  })}
                >
                  <Image source={resolvePhoto(ref)} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
