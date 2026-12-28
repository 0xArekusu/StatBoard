import React from "react";
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/contexts/ThemeContext";
import { useResponsive } from "../../src/hooks/useResponsive";
import { CLOCK_ADVANCE_STEPS, MIN_TOUCH_TARGET } from "../../constants/liveMatchConstants";

interface ClockAdvanceBarProps {
  onAdd: (seconds: number) => void;
  onApply: () => void;
  onCancel: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Single row shown under the score to move the game clock forward.
 * The resulting time is previewed in the clock itself, so everything fits on
 * the narrowest phones.
 */
export function ClockAdvanceBar({ onAdd, onApply, onCancel, style }: ClockAdvanceBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { sp, font, sizes } = useResponsive();

  const buttonStyle = { minHeight: MIN_TOUCH_TARGET, borderRadius: sp.sm };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
          padding: sp.xs,
          gap: sp.xs,
        },
        style,
      ]}
    >
      {CLOCK_ADVANCE_STEPS.map((seconds) => {
        const isMinute = seconds >= 60;
        const label = isMinute
          ? t("clockAdvance.minutes", { value: seconds / 60 })
          : t("clockAdvance.seconds", { value: seconds });
        return (
          <TouchableOpacity
            key={seconds}
            onPress={() => onAdd(seconds)}
            accessibilityRole="button"
            accessibilityLabel={t("clockAdvance.addLabel", { step: label })}
            style={[styles.step, buttonStyle, { backgroundColor: colors.surfaceVariant }]}
          >
            <Text
              numberOfLines={1}
              style={[styles.stepText, { color: colors.text.primary, fontSize: font.lg }]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity
        onPress={onApply}
        accessibilityRole="button"
        accessibilityLabel={t("clockAdvance.apply")}
        style={[styles.iconButton, buttonStyle, { backgroundColor: colors.primary }]}
      >
        <MaterialCommunityIcons name="check" size={sizes.iconMd} color={colors.onPrimary} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel={t("clockAdvance.cancel")}
        style={[styles.iconButton, buttonStyle, { backgroundColor: colors.surfaceVariant }]}
      >
        <MaterialCommunityIcons name="close" size={sizes.iconMd} color={colors.text.primary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  step: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: {
    fontWeight: "bold",
  },
  iconButton: {
    width: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
});
