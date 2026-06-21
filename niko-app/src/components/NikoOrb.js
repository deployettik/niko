// Niko Orb — "Taşacak Bu Deniz"deki gibi: siyah zeminde, tam ortada,
// düz parlak macenta daire + yumuşak hale (SVG radial gradient).
// Durumlar: idle (nefes), listening (dinliyor), thinking (nabız), speaking (dalgalanır).

import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { colors } from "../theme";

export default function NikoOrb({ state = "idle", size = 260 }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    pulse.stopAnimation();
    const dur =
      { idle: 2400, listening: 850, thinking: 1300, speaking: 430 }[state] || 2400;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: dur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: dur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [state]);

  const range =
    state === "speaking"
      ? [0.94, 1.06]
      : state === "listening"
      ? [0.97, 1.05]
      : state === "thinking"
      ? [0.98, 1.035]
      : [0.99, 1.02];

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: range });

  const c = size / 2;
  const coreR = size * 0.30; // çekirdek daire
  const glowR = size * 0.49; // hale

  return (
    <Animated.View style={[styles.wrap, { width: size, height: size, transform: [{ scale }] }]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="nikoGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.nikoGlow} stopOpacity="0.55" />
            <Stop offset="40%" stopColor={colors.nikoGlow} stopOpacity="0.28" />
            <Stop offset="75%" stopColor={colors.nikoGlow} stopOpacity="0.08" />
            <Stop offset="100%" stopColor={colors.nikoGlow} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="nikoCore" cx="50%" cy="40%" r="65%">
            <Stop offset="0%" stopColor={colors.nikoBright} stopOpacity="1" />
            <Stop offset="55%" stopColor={colors.niko} stopOpacity="1" />
            <Stop offset="100%" stopColor={colors.nikoDeep} stopOpacity="1" />
          </RadialGradient>
        </Defs>
        {/* yumuşak hale */}
        <Circle cx={c} cy={c} r={glowR} fill="url(#nikoGlow)" />
        {/* düz parlak macenta çekirdek */}
        <Circle cx={c} cy={c} r={coreR} fill="url(#nikoCore)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
});
