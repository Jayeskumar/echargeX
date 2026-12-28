import React, { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Icon, Sheet, Text } from '@/components/ui';
import { detectDeviceLanguage, LANGUAGE_AUTONYMS, LANGUAGE_PREFERENCES, LANGUAGE_TAGS, type LanguagePreference } from '@/i18n/language';
import { useTheme } from '@/theme';

export interface LanguageSheetProps {
  visible: boolean;
  value: LanguagePreference;
  onSelect: (language: LanguagePreference) => void;
  onClose: () => void;
}

/**
 * Single-choice language list. Each language is shown by its own name ("हिन्दी"), with its name in the
 * current UI language underneath, so people can find their language whatever the app is set to.
 */
export function LanguageSheet({ visible, value, onSelect, onClose }: LanguageSheetProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const deviceLanguage = detectDeviceLanguage();

  return (
    <Sheet visible={visible} onClose={onClose} title={tr('settings.language.sheetTitle')} subtitle={tr('settings.language.sheetSubtitle')} testID="language-sheet">
      <View accessibilityRole="radiogroup" accessibilityLabel={tr('settings.language.sheetTitle')} style={{ gap: t.spacing.sm }}>
        {LANGUAGE_PREFERENCES.map((option) => {
          if (option === 'system') {
            return (
              <LanguageOption
                key={option}
                option={option}
                icon="cellphone-cog"
                title={tr('common:languages.system')}
                subtitle={tr('settings.language.systemOptionHint', { language: LANGUAGE_AUTONYMS[deviceLanguage] })}
                selected={value === option}
                onSelect={onSelect}
              />
            );
          }
          const autonym = LANGUAGE_AUTONYMS[option];
          const translated = tr(`common:languages.${option}`);
          return (
            <LanguageOption
              key={option}
              option={option}
              icon="translate"
              title={autonym}
              subtitle={translated !== autonym ? translated : undefined}
              languageTag={LANGUAGE_TAGS[option]}
              selected={value === option}
              onSelect={onSelect}
            />
          );
        })}
      </View>
    </Sheet>
  );
}

interface LanguageOptionProps {
  option: LanguagePreference;
  icon: string;
  title: string;
  subtitle?: string;
  /** Language of `title`, so VoiceOver reads "हिन्दी" with a Hindi voice. */
  languageTag?: string;
  selected: boolean;
  onSelect: (option: LanguagePreference) => void;
}

const LanguageOption = memo(function LanguageOption({ option, icon, title, subtitle, languageTag, selected, onSelect }: LanguageOptionProps) {
  const t = useTheme();
  return (
    <Pressable
      testID={`language-option-${option}`}
      accessibilityRole="radio"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityLanguage={languageTag}
      accessibilityState={{ selected, checked: selected }}
      onPress={() => onSelect(option)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.md,
        minHeight: t.layout.minTouchTarget + t.spacing.lg,
        paddingHorizontal: t.spacing.lg,
        paddingVertical: t.spacing.md,
        borderRadius: t.radii.lg,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? t.colors.primary : t.colors.border,
        backgroundColor: selected ? t.colors.primarySoft : pressed ? t.colors.surfaceAlt : t.colors.surface,
      })}
    >
      <View
        style={{
          width: t.layout.minTouchTarget,
          height: t.layout.minTouchTarget,
          borderRadius: t.radii.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? t.colors.primary : t.colors.surfaceAlt,
        }}
      >
        <Icon name={icon} size={22} color={selected ? t.colors.onPrimary : t.colors.text} />
      </View>
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="title">{title}</Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={24} color={selected ? t.colors.primary : t.colors.textSubtle} />
    </Pressable>
  );
});
