import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import { resolvePhoto } from '@/assets/images';
import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface PhotoCarouselProps {
  photos: string[];
  name: string;
  height: number;
  /** Extra bottom offset for the dots and counter when content overlaps the photo's bottom edge. */
  overlayInset?: number;
}

/** Full-bleed, paged hero carousel with page dots and an "n / N" counter. */
export function PhotoCarousel({ photos, name, height, overlayInset = 0 }: PhotoCarouselProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
      setIndex(Math.max(0, Math.min(photos.length - 1, next)));
    },
    [width, photos.length],
  );

  if (!photos.length) {
    return (
      <LinearGradient
        colors={[t.colors.primarySoft, t.colors.secondarySoft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="ev-station" size={72} color={t.colors.toneFg.brand} />
      </LinearGradient>
    );
  }

  return (
    <View style={{ width, height, backgroundColor: t.colors.surfaceAlt }}>
      <FlatList
        data={photos}
        keyExtractor={(item, i) => `${i}-${item}`}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => (
          <Image
            source={resolvePhoto(item)}
            style={{ width, height }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={200}
            accessible
            accessibilityRole="image"
            accessibilityLabel={tr('details.photoA11y', { index: i + 1, total: photos.length, name })}
          />
        )}
      />
      {/* Bottom scrim keeps the dots legible on bright photos. */}
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', t.colors.overlay]}
        style={[StyleSheet.absoluteFill, { top: height * 0.6 }]}
      />
      {photos.length > 1 ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', bottom: t.spacing.md + overlayInset, alignSelf: 'center', flexDirection: 'row', gap: 6 }}>
            {photos.map((p, i) => (
              <View
                key={`${i}-${p}`}
                style={{
                  width: i === index ? 18 : 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: i === index ? t.colors.surface : t.colors.overlay,
                  borderWidth: i === index ? 0 : 1,
                  borderColor: t.colors.surface,
                }}
              />
            ))}
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: t.spacing.md,
              bottom: t.spacing.md + overlayInset,
              backgroundColor: t.colors.overlay,
              borderRadius: t.radii.pill,
              paddingHorizontal: t.spacing.sm,
              paddingVertical: 2,
            }}
          >
            <Text variant="captionStrong" color={t.colors.surface} tabular accessibilityElementsHidden>
              {tr('details.photoPage', { index: index + 1, total: photos.length })}
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );
}
