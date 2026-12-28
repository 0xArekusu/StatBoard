import React, { useEffect, useRef } from "react";
import { Insets, Pressable, StyleProp, StyleSheet, ViewStyle } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/contexts/ThemeContext";
import { FAST_FORWARD_BUTTON_SIZE } from "../../constants/liveMatchConstants";

interface FastForwardButtonProps {
  onHoldStart: () => void;
  onHoldEnd: () => void;
  hitSlop?: Insets;
  style?: StyleProp<ViewStyle>;
}

// Keeps the clock moving when the thumb drifts while holding
const RETENTION_OFFSET = { top: 60, bottom: 60, left: 60, right: 60 };

/** Runs the game clock faster for as long as it is held. */
export function FastForwardButton({ onHoldStart, onHoldEnd, hitSlop, style }: FastForwardButtonProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  // Rotating the phone swaps the header mid-hold, and no press-out is sent then
  const onHoldEndRef = useRef(onHoldEnd);
  onHoldEndRef.current = onHoldEnd;
  useEffect(() => () => onHoldEndRef.current(), []);

  return (
    <Pressable
      onPressIn={onHoldStart}
      onPressOut={onHoldEnd}
      hitSlop={hitSlop}
      pressRetentionOffset={RETENTION_OFFSET}
      accessibilityRole="button"
      accessibilityLabel={t("clockAdvance.hold")}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? colors.primary : colors.surfaceVariant },
        style,
      ]}
    >
      {({ pressed }) => (
        <MaterialCommunityIcons
          name="fast-forward"
          size={14}
          color={pressed ? colors.onPrimary : colors.primary}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: FAST_FORWARD_BUTTON_SIZE,
    height: FAST_FORWARD_BUTTON_SIZE,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
