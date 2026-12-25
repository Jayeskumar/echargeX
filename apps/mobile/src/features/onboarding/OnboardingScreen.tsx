import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, FadeInUp, Icon, Text, useReducedMotion } from '@/components/ui';
import { BrandLogo } from '@/features/auth/components/BrandLogo';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { useTheme } from '@/theme';

import { PaginationDots } from './components/PaginationDots';
import { ONBOARDING_SLIDES, type OnboardingPath, type OnboardingSlide } from './slides';

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<OnboardingSlide>);

export default function OnboardingScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('onboarding');
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [pageWidth, setPageWidth] = useState(windowWidth);
  const [index, setIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const listRef = useRef<FlatList<OnboardingSlide>>(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const completeOnboarding = usePreferencesStore((s) => s.completeOnboarding);

  const lastIndex = ONBOARDING_SLIDES.length - 1;
  const isLast = index === lastIndex;

  useEffect(() => {
    analytics.screen('onboarding');
    analytics.track('onboarding_started');
  }, []);

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(lastIndex, next));
      listRef.current?.scrollToIndex({ index: clamped, animated: !reduceMotion });
      setIndex(clamped);
      const slide = ONBOARDING_SLIDES[clamped];
      if (slide) AccessibilityInfo.announceForAccessibility(tr(`slides.${slide.key}.title`));
    },
    [lastIndex, reduceMotion, tr],
  );

  // Android hardware back steps back through the slides before leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) {
        goTo(index - 1);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [index, goTo]);

  const finish = useCallback(
    (path: OnboardingPath) => {
      haptics.success();
      completeOnboarding();
      analytics.track('onboarding_completed', { path, last_slide: index + 1 });
      if (path === 'vendor') {
        router.replace('/vendor/register');
      } else if (path === 'sign_in') {
        router.replace('/sign-in');
      } else {
        router.replace('/explore');
        // Location primer: the user has just read why location is used; now show the OS dialog.
        useLocationStore
          .getState()
          .requestAndLocate()
          .catch((e: unknown) => logger.warn('onboarding', 'Location request failed', e));
      }
    },
    [completeOnboarding, index],
  );

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth <= 0) return;
      const next = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
      if (next !== index) {
        haptics.selection();
        setIndex(next);
      }
    },
    [index, pageWidth],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== pageWidth) setPageWidth(w);
  };

  const renderItem = useCallback(
    ({ item, index: i }: ListRenderItemInfo<OnboardingSlide>) => (
      <Slide slide={item} index={i} width={pageWidth} scrollX={scrollX} reduceMotion={reduceMotion} />
    ),
    [pageWidth, scrollX, reduceMotion],
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, t.spacing.lg) }} testID="onboarding-screen">
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />

      {/* Brand header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: t.layout.screenPadding,
          minHeight: t.layout.minTouchTarget + t.spacing.sm,
        }}
      >
        <BrandLogo size={32} />
        {!isLast ? (
          <Pressable
            testID="onboarding-skip"
            accessibilityRole="button"
            accessibilityLabel={tr('skip')}
            accessibilityHint={tr('skipHint')}
            onPress={() => {
              analytics.track('onboarding_skipped', { from_slide: index + 1 });
              goTo(lastIndex);
            }}
            hitSlop={8}
            style={({ pressed }) => ({
              minHeight: t.layout.minTouchTarget,
              minWidth: t.layout.minTouchTarget,
              paddingHorizontal: t.spacing.md,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: t.radii.pill,
              backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent',
            })}
          >
            <Text variant="label" color="textMuted">
              {tr('skip')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Pager */}
      <View style={{ flex: 1 }} onLayout={onLayout}>
        <AnimatedFlatList
          ref={listRef}
          data={ONBOARDING_SLIDES}
          keyExtractor={(s) => s.key}
          renderItem={renderItem}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: pageWidth, offset: pageWidth * i, index: i })}
          extraData={pageWidth}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
          scrollEventThrottle={16}
          onMomentumScrollEnd={onMomentumEnd}
          testID="onboarding-pager"
        />
      </View>

      {/* Footer: dots + actions */}
      <View style={{ paddingHorizontal: t.layout.screenPadding, gap: t.spacing.lg, paddingTop: t.spacing.md, width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <PaginationDots
            count={ONBOARDING_SLIDES.length}
            index={index}
            scrollX={scrollX}
            pageWidth={pageWidth}
            reduceMotion={reduceMotion}
            label={tr('progress', { current: index + 1, total: ONBOARDING_SLIDES.length })}
          />
        </View>
        {isLast ? (
          <View style={{ gap: t.spacing.sm }} testID="onboarding-paths">
            <Button
              title={tr('paths.driver')}
              leftIcon="map-search-outline"
              size="lg"
              fullWidth
              onPress={() => finish('driver')}
              accessibilityHint={tr('paths.driverHint')}
              testID="onboarding-driver"
            />
            <Text variant="caption" color="textMuted" align="center">
              {tr('paths.locationPrimer')}
            </Text>
            <Button
              title={tr('paths.vendor')}
              leftIcon="storefront-outline"
              variant="outline"
              size="lg"
              fullWidth
              onPress={() => finish('vendor')}
              accessibilityHint={tr('paths.vendorHint')}
              testID="onboarding-vendor"
            />
            <Pressable
              testID="onboarding-sign-in"
              accessibilityRole="link"
              accessibilityLabel={tr('paths.signInA11y')}
              onPress={() => finish('sign_in')}
              style={{ minHeight: t.layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="callout" color="textMuted">
                {tr('paths.haveAccount')}{' '}
                <Text variant="callout" color="primary" weight="600">
                  {tr('paths.signIn')}
                </Text>
              </Text>
            </Pressable>
          </View>
        ) : (
          <Button
            title={index === lastIndex - 1 ? tr('getStarted') : tr('next')}
            rightIcon="arrow-right"
            size="lg"
            fullWidth
            onPress={() => goTo(index + 1)}
            testID="onboarding-next"
          />
        )}
      </View>
    </View>
  );
}

const Slide = React.memo(function Slide({
  slide,
  index,
  width,
  scrollX,
  reduceMotion,
}: {
  slide: OnboardingSlide;
  index: number;
  width: number;
  scrollX: Animated.Value;
  reduceMotion: boolean;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('onboarding');
  const highlights = tr(`slides.${slide.key}.highlights`, { returnObjects: true }) as unknown;
  const bullets = Array.isArray(highlights) ? highlights.filter((h): h is string => typeof h === 'string') : [];

  const inputRange = [(index - 1) * width, index * width, (index + 1) * width];
  const imageStyle = reduceMotion || width <= 0
    ? null
    : {
        opacity: scrollX.interpolate({ inputRange, outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }),
        transform: [
          { translateX: scrollX.interpolate({ inputRange, outputRange: [width * 0.25, 0, -width * 0.25], extrapolate: 'clamp' }) },
          { scale: scrollX.interpolate({ inputRange, outputRange: [0.9, 1, 0.9], extrapolate: 'clamp' }) },
        ],
      };

  return (
    // Vertical scroll keeps large-text / small-screen layouts usable; the illustration absorbs spare height.
    <ScrollView
      style={{ width }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.layout.screenPadding, paddingTop: t.spacing.md, paddingBottom: t.spacing.sm, gap: t.spacing.xl }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      bounces={false}
      testID={`onboarding-slide-${slide.key}`}
    >
      <Animated.View
        style={[
          {
            flex: 1,
            minHeight: 140,
            borderRadius: t.radii.xxxl,
            overflow: 'hidden',
            borderWidth: t.isDark ? 1 : 0,
            borderColor: t.colors.highlight,
          },
          imageStyle,
        ]}
      >
        <LinearGradient
          colors={[t.colors.toneBg[slide.tone], t.colors.background]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <Image
            source={slide.image}
            style={{ width: '92%', height: '92%' }}
            contentFit="contain"
            transition={reduceMotion ? 0 : t.motion.normal}
            accessible={false}
            accessibilityIgnoresInvertColors
          />
        </LinearGradient>
      </Animated.View>

      <View style={{ gap: t.spacing.md, width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center' }}>
        <View
          style={{
            alignSelf: 'flex-start',
            paddingHorizontal: t.spacing.md,
            paddingVertical: t.spacing.xs,
            borderRadius: t.radii.pill,
            backgroundColor: t.colors.toneBg[slide.tone],
          }}
        >
          <Text variant="overline" color={t.colors.toneFg[slide.tone]}>
            {tr(`slides.${slide.key}.eyebrow`)}
          </Text>
        </View>
        <Text variant="h1" accessibilityRole="header">
          {tr(`slides.${slide.key}.title`)}
        </Text>
        <Text variant="body" color="textMuted">
          {tr(`slides.${slide.key}.body`)}
        </Text>
        {slide.services ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }} accessible accessibilityLabel={tr('servicesA11y')}>
            {slide.services.map((svc) => {
              const c = t.colors.category[svc.category];
              return (
                <View
                  key={svc.key}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: t.spacing.xs,
                    minHeight: 32,
                    paddingHorizontal: t.spacing.md,
                    borderRadius: t.radii.pill,
                    backgroundColor: c.soft,
                  }}
                >
                  <Icon name={svc.icon} size={16} color={c.onSoft} />
                  <Text variant="label" color={c.onSoft}>
                    {tr(`slides.services.services.${svc.key}`)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <View style={{ gap: t.spacing.sm }}>
          {bullets.map((b, i) => (
            <FadeInUp key={b} index={i} delay={t.motion.normal} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: t.radii.md,
                  backgroundColor: t.colors.toneBg[slide.tone],
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={slide.highlightIcons[i] ?? 'check'} size={18} color={t.colors.toneFg[slide.tone]} />
              </View>
              <Text variant="callout" style={{ flex: 1 }}>
                {b}
              </Text>
            </FadeInUp>
          ))}
        </View>
      </View>
    </ScrollView>
  );
});
